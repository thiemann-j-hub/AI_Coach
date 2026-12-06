import { describe, expect, it } from "vitest";
import { getScenario } from "@/lib/simulation/scenarios";
import type { SimulationDoc } from "@/lib/server/simulation-store";
import {
  runLiveSession,
  type LiveDeps,
  type LiveSocket,
  type Upstream,
  type UpstreamConfig,
  type UpstreamEvents,
  WS_OPEN,
} from "./live-session";

/** Kleine Attrappen wie im Haupttest (gleiche wie in welle2). */
function fakeSocket() {
  const handlers: Record<string, Array<(...a: never[]) => void>> = { message: [], close: [], error: [] };
  const sent: Array<string | Buffer> = [];
  let state = WS_OPEN;
  const ws: LiveSocket & { sent: typeof sent; emit(ev: string, ...a: unknown[]): void } = {
    sent,
    get readyState() {
      return state;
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

function fakeUpstream() {
  const calls: Array<{ k: string; v?: unknown }> = [];
  let events: UpstreamEvents | null = null;
  let cfg: UpstreamConfig | null = null;
  const up: Upstream = {
    sendAudio: () => void calls.push({ k: "audio" }),
    sendText: (text, turnComplete) => void calls.push({ k: "text", v: { text, turnComplete } }),
    sendHistory: () => void calls.push({ k: "history" }),
    sendToolResponse: (r) => void calls.push({ k: "tool", v: r }),
    close: () => void calls.push({ k: "close" }),
  };
  const connect: LiveDeps["connect"] = async (c, ev) => {
    cfg = c;
    events = ev;
    return up;
  };
  return { calls, connect, ev: () => events!, cfg: () => cfg! };
}

function doc(over: Partial<SimulationDoc> = {}): SimulationDoc {
  return {
    id: "sim-abcdefgh",
    sessionId: "sim:u1",
    docType: "simulation",
    uid: "u1",
    scenarioId: "sim-coaching-morgan",
    createdAt: new Date(1_000_000).toISOString(),
    updatedAt: new Date(1_000_000).toISOString(),
    status: "active",
    turns: [{ role: "persona", text: "Hi!", ts: new Date(1_000_000).toISOString() }],
    convoLocale: "de",
    ...over,
  };
}

const ticket = { uid: "u1", email: null, oid: null, simId: "sim-abcdefgh" };
const json = (ws: ReturnType<typeof fakeSocket>) => ws.sent.filter((s) => typeof s === "string").map((s) => JSON.parse(s as string));
const tick = () => new Promise((r) => setTimeout(r, 0));

function deps(up: ReturnType<typeof fakeUpstream>, d: SimulationDoc, over: Partial<LiveDeps> = {}) {
  const saved: SimulationDoc[] = [];
  let now = 1_000_000 + 60_000;
  const base: LiveDeps = {
    connect: up.connect,
    // Paket 2, C3: Speicher wie der echte. Gelesen wird eine frische Kopie, geschrieben nur die Änderung des Relais.
    loadSim: async () => structuredClone(d),
    updateSim: async (_u, _s, mutate) => {
      const frisch = structuredClone(d);
      if (mutate(frisch) === false) return frisch;
      Object.assign(d, frisch);
      saved.push(structuredClone(d));
      return structuredClone(d);
    },
    loadScenario: async (_u, id) => getScenario(id),
    budget: async () => ({ allowed: true }),
    now: () => now,
    log: () => {},
    model: "gemini-3.8-live",
    idleMs: 60_000,
    ...over,
  };
  return { deps: base, saved, advance: (ms: number) => (now += ms) };
}

/**
 * 06.12.2026, freie Rolle im Sprachweg (am Lauf vermerkt, Schalter COACH_ROLLE): kurze Anweisung ohne Spielbuch; die
 * Spielleitung beobachtet weiter für die Auswertung, schickt der Rolle aber keine Notizen.
 */
describe("Sprachmodus Live — freie Rolle", () => {
  const regie: LiveDeps["regie"] = async () => ({ stufe: 1, erfuellt: ["Anerkennung kam"], eskaliert: false, notiz: "Du stehst jetzt auf Stufe 1.", turn: 3, ts: "t" });

  it("kurze Anweisung mit den Gesprächsregeln voran; das Spielbuch wird nicht geladen", async () => {
    const ws = fakeSocket();
    const up = fakeUpstream();
    let geladen = 0;
    const { deps: d } = deps(up, doc({ rolle: "frei" }), { loadSpielbuch: async () => { geladen++; return "1. SACHKERN: fertige Sätze"; } });
    const run = runLiveSession(ws, ticket, d);
    await tick();
    const anweisung = up.cfg().systemInstruction;
    expect(anweisung).toContain("=== SO SPRICHST DU (das Wichtigste) ===");
    expect(anweisung).toContain("=== GESPROCHENES GESPRÄCH ===");
    expect(anweisung).not.toContain("SPIELBUCH");
    expect(anweisung).not.toContain("FREIGABE-REGEL");
    expect(geladen).toBe(0);
    ws.emit("close");
    await run;
  });

  it("die Spielleitung beobachtet und speichert, schickt der Rolle aber keine Notiz", async () => {
    const ws = fakeSocket();
    const up = fakeUpstream();
    const { deps: d, saved } = deps(up, doc({ rolle: "frei" }), { regie });
    const run = runLiveSession(ws, ticket, d);
    await tick();
    up.ev().onInputText("Ich sehe, wie viel du leistest.");
    up.ev().onOutputText("Danke.");
    up.ev().onTurnComplete();
    await tick();
    await tick();
    await tick();
    expect(up.calls.some((c) => c.k === "text" && String((c.v as { text: string }).text).includes("REGIE"))).toBe(false);
    expect(saved.at(-1)?.regie?.[0]?.stufe).toBe(1);
    expect(saved.at(-1)?.regie?.[0]?.delivered).toBe(false);
    ws.emit("close");
    await run;
  });

  it("ohne den Vermerk am Lauf bleibt alles wie bisher (Notiz geht an die Rolle)", async () => {
    const ws = fakeSocket();
    const up = fakeUpstream();
    const { deps: d } = deps(up, doc(), { regie });
    const run = runLiveSession(ws, ticket, d);
    await tick();
    expect(up.cfg().systemInstruction).not.toContain("SO SPRICHST DU");
    up.ev().onInputText("Ich sehe, wie viel du leistest.");
    up.ev().onOutputText("Danke.");
    up.ev().onTurnComplete();
    await tick();
    await tick();
    await tick();
    expect(up.calls.some((c) => c.k === "text" && String((c.v as { text: string }).text).includes("REGIE"))).toBe(true);
    ws.emit("close");
    await run;
  });

  it("ein Beitrag der Rolle ohne Buchstaben („…“) wird weder gespeichert noch gemeldet", async () => {
    const ws = fakeSocket();
    const up = fakeUpstream();
    const d0 = doc({ rolle: "frei" });
    const { deps: d } = deps(up, d0);
    const run = runLiveSession(ws, ticket, d);
    await tick();
    up.ev().onOutputText("…");
    up.ev().onTurnComplete();
    await tick();
    await tick();
    expect(d0.turns).toHaveLength(1);
    expect(json(ws).some((m) => m.t === "turn")).toBe(false);
    ws.emit("close");
    await run;
  });

  it("Marken für Stille aus der Mitschrift des Live-Modells stehen nicht im Verlauf", async () => {
    const ws = fakeSocket();
    const up = fakeUpstream();
    const d0 = doc();
    const { deps: d } = deps(up, d0);
    const run = runLiveSession(ws, ticket, d);
    await tick();
    up.ev().onInputText("Was bräuchten Sie von mir?");
    up.ev().onOutputText("Eine feste Abstimmung vorab.<no speech>{pause}");
    up.ev().onTurnComplete();
    await tick();
    await tick();
    expect(d0.turns.at(-1)?.text).toBe("Eine feste Abstimmung vorab.");
    ws.emit("close");
    await run;
  });
});
