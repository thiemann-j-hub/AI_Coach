import { describe, expect, it } from "vitest";
import { getScenario } from "@/lib/simulation/scenarios";
import type { SimulationDoc } from "@/lib/server/simulation-store";
import {
  AVATAR_RUECKSTAU_MAX_BYTES,
  runLiveSession,
  type LiveDeps,
  type LiveSocket,
  type Upstream,
  type UpstreamConfig,
  type UpstreamEvents,
  WS_OPEN,
} from "./live-session";
import type { LiveTicket } from "./ticket-store";

/**
 * Avatar-Probe (05.12.2026): das Relais mit bewegtem Gesicht. Trägt die Karte ein geprüftes Gesicht, verlangt das
 * Relais Video, meldet `ready` mit `avatar: true` und reicht den Videostrom durch. Ohne Gesicht bleibt alles beim Ton.
 */
function fakeSocket() {
  const handlers: Record<string, Array<(...a: never[]) => void>> = { message: [], close: [], error: [] };
  const sent: Array<string | Buffer> = [];
  let state = WS_OPEN;
  const ws: LiveSocket & { sent: typeof sent; gestaut: number; emit(ev: string, ...a: unknown[]): void } = {
    sent,
    gestaut: 0,
    get readyState() {
      return state;
    },
    get bufferedAmount() {
      return ws.gestaut;
    },
    send: (d) => void sent.push(d),
    close: () => {
      if (state !== WS_OPEN) return;
      state = 3;
      for (const h of handlers.close) (h as () => void)();
    },
    on: (ev: string, fn: (...a: never[]) => void) => void handlers[ev].push(fn),
    emit: (ev, ...a) => {
      for (const h of handlers[ev]) (h as (...x: unknown[]) => void)(...a);
    },
  };
  return ws;
}

type Verbindung = { cfg: UpstreamConfig; ev: UpstreamEvents; texte: string[]; zu: boolean };

const T0 = 1_000_000;
const ERSTER_SATZ = "Guten Morgen. Du wolltest mich sprechen?";
const tick = () => new Promise((r) => setTimeout(r, 0));
const ruhe = async () => {
  for (let i = 0; i < 6; i++) await tick();
};
const frame = (m: Record<string, unknown>) => Buffer.from(JSON.stringify(m));

function doc(over: Partial<SimulationDoc> = {}): SimulationDoc {
  return {
    id: "sim-abcdefgh",
    sessionId: "sim:u1",
    docType: "simulation",
    uid: "u1",
    scenarioId: "sim-coaching-morgan",
    createdAt: new Date(T0).toISOString(),
    updatedAt: new Date(T0).toISOString(),
    status: "active",
    turns: [{ role: "persona", text: ERSTER_SATZ, ts: new Date(T0).toISOString() }],
    convoLocale: "de",
    ...over,
  };
}

function sitzung(
  karte: Partial<LiveTicket> = {},
  d: SimulationDoc = doc(),
  over: Partial<LiveDeps> = {},
  /** Läuft, während die Verbindung noch aufgebaut wird (sie trägt dann noch nicht). */
  beimAufbau?: (v: Verbindung, nr: number) => void
) {
  const ws = fakeSocket();
  const liste: Verbindung[] = [];
  const protokoll: Array<{ ereignis: string; daten?: Record<string, unknown> }> = [];
  let now = T0 + 60_000;
  const deps: LiveDeps = {
    connect: async (cfg, ev) => {
      const v: Verbindung = { cfg, ev, texte: [], zu: false };
      const up: Upstream = {
        sendAudio: () => {},
        sendText: (text) => void v.texte.push(text),
        sendHistory: () => {},
        close: () => {
          v.zu = true;
        },
      };
      liste.push(v);
      if (beimAufbau) {
        await tick();
        beimAufbau(v, liste.length);
      }
      return up;
    },
    loadSim: async () => structuredClone(d),
    updateSim: async (_u, _s, mutate) => {
      const frisch = structuredClone(d);
      if (mutate(frisch) === false) return frisch;
      Object.assign(d, frisch);
      return structuredClone(d);
    },
    loadScenario: async (_u, id) => getScenario(id),
    budget: async () => ({ allowed: true }),
    now: () => now,
    log: (_stufe, ereignis, daten) => void protokoll.push({ ereignis, daten }),
    model: "gemini-3.8-live",
    idleMs: 60_000,
    sitzungen: new Map(),
    ...over,
  };
  const ticket: LiveTicket = { uid: "u1", email: null, oid: null, simId: "sim-abcdefgh", ...karte };
  const run = runLiveSession(ws, ticket, deps, {});
  return {
    ws,
    liste,
    d,
    protokoll,
    run,
    advance: (ms: number) => (now += ms),
    json: () => ws.sent.filter((s) => typeof s === "string").map((s) => JSON.parse(s as string)),
    binaer: () => ws.sent.filter((s): s is Buffer => Buffer.isBuffer(s)),
    v: () => liste[liste.length - 1],
    ende: async () => {
      ws.close();
      await run;
    },
  };
}

const kopf = (n: number) => Buffer.from(`KOPF-${n}`);
const stueck = (n: number) => Buffer.from(`STUECK-${n}`);

describe("Karte mit Gesicht", () => {
  it("verlangt beim Live-Modell das Gesicht und meldet dem Browser `avatar: true`", async () => {
    const s = sitzung({ avatar: "Kira" });
    await ruhe();
    expect(s.v().cfg.avatar).toBe("Kira");
    expect(s.json()[0]).toMatchObject({ t: "ready", avatar: true });
    await s.ende();
  });

  it("ohne Gesicht bleibt alles beim Ton: kein Feld in der Verbindung, keins in `ready`", async () => {
    const s = sitzung();
    await ruhe();
    expect(s.v().cfg.avatar).toBeUndefined();
    expect(s.json()[0].t).toBe("ready");
    expect("avatar" in s.json()[0]).toBe(false);
    await s.ende();
  });

  it("ein Name, der nicht geprüft ist, zählt nicht (auch nicht aus einer gefälschten Karte)", async () => {
    const s = sitzung({ avatar: "Ben" });
    await ruhe();
    expect(s.v().cfg.avatar).toBeUndefined();
    expect("avatar" in s.json()[0]).toBe(false);
    await s.ende();
  });
});

describe("Videostrom durch das Relais", () => {
  it("reicht die Stücke unverändert und in Reihenfolge an den Browser", async () => {
    const s = sitzung({ avatar: "Kira" });
    await ruhe();
    s.v().ev.onVideo?.(kopf(1));
    s.v().ev.onVideo?.(stueck(1));
    s.v().ev.onVideo?.(stueck(2));
    expect(s.binaer().map(String)).toEqual(["KOPF-1", "STUECK-1", "STUECK-2"]);
    await s.ende();
  });

  it("vor `ready` geht kein Stück hinaus; danach kommt zuerst das Kopfstück", async () => {
    // Der Lauf beginnt mit angehaltener Uhr (Mikrofon-Check): Zwischen Verbindung und `ready` wird gespeichert.
    let los: () => void = () => {};
    const warte = new Promise<void>((r) => (los = r));
    const d = doc({ pauseSince: new Date(T0).toISOString() });
    const s = sitzung({ avatar: "Kira" }, d, {
      updateSim: async (_u, _s, mutate) => {
        await warte;
        const frisch = structuredClone(d);
        if (mutate(frisch) === false) return frisch;
        Object.assign(d, frisch);
        return structuredClone(d);
      },
    });
    await ruhe();
    expect(s.json()).toEqual([]); // noch kein `ready`
    s.v().ev.onVideo?.(kopf(1));
    s.v().ev.onVideo?.(stueck(1));
    expect(s.binaer()).toEqual([]);
    los();
    await ruhe();
    expect(s.json()[0]).toMatchObject({ t: "ready", avatar: true });
    s.v().ev.onVideo?.(stueck(2));
    expect(s.binaer().map(String)).toEqual(["KOPF-1", "STUECK-2"]);
    await s.ende();
  });

  it("nach einem Verbindungswechsel beginnt der Strom der neuen Verbindung mit ihrem Kopfstück", async () => {
    // Die zweite Verbindung sendet schon im Aufbau (ihr Kopfstück zuerst), bevor sie trägt.
    const s = sitzung({ avatar: "Kira" }, doc(), {}, (v, nr) => {
      if (nr !== 2) return;
      v.ev.onVideo?.(kopf(2));
      v.ev.onVideo?.(stueck(20));
    });
    await ruhe();
    const alt = s.v();
    alt.ev.onVideo?.(kopf(1));
    alt.ev.onVideo?.(stueck(1));
    // Vorsorglicher Wechsel: Das Modell kündigt den Abbau an, eine frische Marke liegt vor.
    alt.ev.onGoAway();
    alt.ev.onResumptionHandle("marke-1");
    await ruhe();
    expect(s.liste.length).toBe(2);
    const neu = s.v();
    expect(neu.cfg).toMatchObject({ avatar: "Kira", resumeHandle: "marke-1" });
    expect(alt.zu).toBe(true);
    // Was die neue Verbindung im Aufbau schickte, ging nicht hinaus. Ihr erstes Stück als tragende bringt das Kopfstück mit.
    expect(s.binaer().map(String)).toEqual(["KOPF-1", "STUECK-1"]);
    neu.ev.onVideo?.(stueck(21));
    alt.ev.onVideo?.(stueck(99)); // Nachzügler der abgelösten Verbindung
    expect(s.binaer().map(String)).toEqual(["KOPF-1", "STUECK-1", "KOPF-2", "STUECK-21"]);
    await s.ende();
  });

  it("verwirft Stücke erst bei großem Rückstau zum Browser und holt danach wieder auf", async () => {
    const s = sitzung({ avatar: "Kira" });
    await ruhe();
    s.v().ev.onVideo?.(kopf(1));
    s.ws.gestaut = AVATAR_RUECKSTAU_MAX_BYTES + 1;
    s.v().ev.onVideo?.(stueck(1));
    s.v().ev.onVideo?.(stueck(2));
    s.ws.gestaut = 0;
    s.v().ev.onVideo?.(stueck(3));
    expect(s.binaer().map(String)).toEqual(["KOPF-1", "STUECK-3"]);
    expect(s.protokoll.filter((p) => p.ereignis === "live-avatar-rueckstau").length).toBe(1);
    await s.ende();
  });

  it("Leerlauf-Video hält den vorsorglichen Wechsel nicht auf (die Marke bleibt frisch)", async () => {
    const s = sitzung({ avatar: "Kira" });
    await ruhe();
    s.v().ev.onResumptionHandle("marke-1");
    s.v().ev.onVideo?.(kopf(1));
    s.v().ev.onVideo?.(stueck(1));
    s.v().ev.onGoAway();
    await ruhe();
    expect(s.liste.length).toBe(2);
    expect(s.v().cfg.resumeHandle).toBe("marke-1");
    await s.ende();
  });
});

describe("Gespräch mit Gesicht", () => {
  it("speichert den Zug aus der Mitschrift und misst die Antwortzeit am ersten Stück der Mitschrift", async () => {
    const s = sitzung({ avatar: "Kira" });
    await ruhe();
    const v = s.v();
    v.ev.onVideo?.(kopf(1));
    v.ev.onInputText("Hallo Alex, hast Du kurz Zeit?");
    s.advance(1800);
    v.ev.onVideo?.(stueck(1));
    v.ev.onOutputText("Klar, worum geht es?");
    v.ev.onUsage?.({ textEin: 4000, audioEin: 100, textAus: 0, audioAus: 50, videoAus: 12_384 });
    v.ev.onTurnComplete();
    await ruhe();
    const zug = s.json().find((m) => m.t === "turn");
    expect(zug).toMatchObject({ user: "Hallo Alex, hast Du kurz Zeit?", persona: "Klar, worum geht es?" });
    await s.ende();
    expect(s.d.turns.slice(-2).map((t) => t.text)).toEqual(["Hallo Alex, hast Du kurz Zeit?", "Klar, worum geht es?"]);
    expect(s.d.liveStats).toMatchObject({ antworten: 1, p50Ms: 1800 });
    // Sprechzeit aus den Video-Tokens: 12.384 Tokens zu 6.192 je Sekunde sind 2 Sekunden.
    expect(s.d.liveStats?.verbrauch).toMatchObject({ videoAus: 12_384, tonAusMs: 2000 });
    const zeile = s.protokoll.find((p) => p.ereignis === "live-verbrauch");
    expect(zeile?.daten).toMatchObject({ avatar: "Kira", videoAus: 12_384 });
  });

  it("meldet Beginn und Ende jedes Redebeitrags, auch der Eröffnung (der Browser sieht es am Video nicht)", async () => {
    const s = sitzung({ avatar: "Kira" });
    await ruhe();
    s.ws.sent.length = 0;
    const v = s.v();
    v.ev.onOutputText("Klar, ");
    v.ev.onOutputText("worum geht es?");
    v.ev.onTurnComplete();
    await ruhe();
    v.ev.onInputText("Um Dein Projekt.");
    v.ev.onOutputText("Das läuft");
    v.ev.onInterrupted();
    v.ev.onOutputText(" gut."); // Nachzügler der abgebrochenen Antwort: kein neuer Beginn
    v.ev.onTurnComplete();
    await ruhe();
    expect(s.json().filter((m) => m.t === "speaking").map((m) => m.on)).toEqual([true, false, true, false]);
    await s.ende();
  });

  it("ohne Gesicht gibt es diese Meldung nicht (der Browser sieht es am Tonstrom)", async () => {
    const s = sitzung();
    await ruhe();
    s.v().ev.onOutputText("Klar, worum geht es?");
    s.v().ev.onTurnComplete();
    await ruhe();
    expect(s.json().some((m) => m.t === "speaking")).toBe(false);
    await s.ende();
  });

  it("nach einem Einwurf bleibt die Mitschrift, wie sie ist (ohne eigenen Tonstrom gibt es kein Maß für das Gehörte)", async () => {
    const s = sitzung({ avatar: "Kira" });
    await ruhe();
    const v = s.v();
    v.ev.onInputText("Ich wollte über Dein Projekt sprechen.");
    v.ev.onOutputText("Das Projekt läuft gut, ich habe alles im Griff und");
    v.ev.onInterrupted();
    v.ev.onTurnComplete();
    await ruhe();
    expect(s.json().some((m) => m.t === "interrupted")).toBe(true);
    const zug = s.json().find((m) => m.t === "turn");
    expect(zug?.persona).toBe("Das Projekt läuft gut, ich habe alles im Griff und");
    await s.ende();
    expect(s.d.liveStats).toMatchObject({ unterbrechungen: 1, gekuerztZeichen: 0 });
  });
});
