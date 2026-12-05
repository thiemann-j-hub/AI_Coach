import "server-only";

import { GoogleGenAI, Modality, Type, type LiveServerMessage } from "@google/genai";
import { beobachteRegie } from "@/ai/flows/simulation-regie";
import { vertexHost } from "@/ai/gemini-backend";
import { logger } from "@/lib/logger";
import { checkAndConsumeBudget } from "@/lib/server/cost-cap";
import { KI_AUS_TEXT, kiSchalterAus } from "@/lib/server/credits/entitlement";
import { ensureSpielbuch } from "@/lib/server/spielbuch/store";
import { getScenarioForUser } from "@/lib/server/scenario-store";
import { pruefeEnde } from "@/ai/flows/simulation-ende-pruefung";
import { getSimulation, updateSimulation } from "@/lib/server/simulation-store";
import { zaehlpunkt } from "@/lib/server/trichter";
import { verbrauchAusMeldung } from "@/lib/simulation/live-kosten";
import { coachEndeOn, coachLiveLocation, coachLiveModel, coachLiveStilleMs, coachRegieOn } from "@/lib/simulation/flags";
import {
  DENK_STILLE_MS,
  ENDE_WERKZEUG,
  runLiveSession,
  type ConnectUpstream,
  type LiveDeps,
  type LiveSocket,
  type Upstream,
  WS_OPEN,
} from "./live-session";
import { liveTicketStore } from "./ticket-store";
import { createVertexAvatarConnector } from "./live-avatar";

/**
 * Sprachmodus Live — Anschluss an die echte Außenwelt (N4-231):
 *   1. `createVertexLiveConnector` spricht Gemini Live auf Vertex AI (Dienstkonto, EU-Mehrfachregion,
 *      Host aiplatform.eu.rep.googleapis.com — der SDK-Standardhost antwortet dort mit 404).
 *   2. `registerLiveAccept` hängt die Annahme neuer Browser-Sockets an `globalThis`, wo der
 *      Server-Mantel (server/live-server.js) sie findet: Karte prüfen, Sitzung fahren.
 * Die Ticket-Route importiert dieses Modul — so ist die Annahme registriert, bevor der erste
 * Socket kommt (die Karte geht der Verbindung immer voraus).
 */

const CONNECT_TIMEOUT_MS = 20_000;
const HELLO_TIMEOUT_MS = 5_000;

export function liveConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean((env.VERTEX_PROJECT ?? "").trim() && (env.GOOGLE_SA_KEY_JSON ?? "").trim());
}

type Credentials = NonNullable<NonNullable<ConstructorParameters<typeof GoogleGenAI>[0]["googleAuthOptions"]>["credentials"]>;

function genAi(): GoogleGenAI {
  const project = (process.env.VERTEX_PROJECT ?? "").trim();
  if (!project) throw new Error("VERTEX_PROJECT fehlt (Sprachmodus Live)");
  const raw = (process.env.GOOGLE_SA_KEY_JSON ?? "").trim();
  if (!raw) throw new Error("GOOGLE_SA_KEY_JSON fehlt (Sprachmodus Live)");
  const credentials = JSON.parse(raw) as Credentials;
  const location = coachLiveLocation();
  return new GoogleGenAI({
    vertexai: true,
    project,
    location,
    httpOptions: { apiVersion: "v1beta1", baseUrl: `https://${vertexHost(location)}/` },
    googleAuthOptions: { credentials, scopes: ["https://www.googleapis.com/auth/cloud-platform"] },
  });
}

export function createVertexLiveConnector(): ConnectUpstream {
  const avatarAnschluss = createVertexAvatarConnector();
  return async (cfg, ev) => {
    // Avatar-Probe (05.12.2026): Trägt die Karte ein Gesicht, geht die Sitzung über den eigenen Avatar-Anschluss.
    if (cfg.avatar) return avatarAnschluss(cfg, ev);
    const ai = genAi();
    let closedByUs = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frist = new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(new Error("Live-Verbindung: keine Antwort in 20 s")), CONNECT_TIMEOUT_MS);
    });
    const verbinden = ai.live.connect({
      model: cfg.model,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voice } },
          languageCode: cfg.languageCode,
        },
        systemInstruction: { parts: [{ text: cfg.systemInstruction }] },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        // Wiederaufnahme-Marke + gleitendes Fenster: Gespräche über der Sitzungsgrenze laufen weiter.
        sessionResumption: cfg.resumeHandle ? { handle: cfg.resumeHandle } : {},
        contextWindowCompression: { slidingWindow: {} },
        // Welle 2: die Rolle beendet das Gespräch selbst (Endbedingungen) über ein Werkzeug.
        ...(cfg.endeWerkzeug
          ? {
              tools: [
                {
                  functionDeclarations: [
                    {
                      name: ENDE_WERKZEUG,
                      description:
                        "Beendet das Gespräch, NACHDEM du dich verabschiedet hast und eine Endbedingung erfüllt ist. grund: ein Satz, warum. ergebnis: ziel (Ergebnis erreicht), verabschiedung (das Gegenüber hat beendet) oder abbruch (du brichst nach einem Eskalations-Trigger ab).",
                      parameters: {
                        type: Type.OBJECT,
                        properties: {
                          grund: { type: Type.STRING, description: "Ein Satz, warum das Gespräch zu Ende ist." },
                          ergebnis: { type: Type.STRING, enum: ["ziel", "verabschiedung", "abbruch"] },
                        },
                        required: ["grund", "ergebnis"],
                      },
                    },
                  ],
                },
              ],
            }
          : {}),
        // Sprechpause (04.12.2026, gemessen mit echtem Ton): So lange Stille gilt als Ende des Beitrags. Ohne Wert
        // gilt die Voreinstellung von Google (rund 0,8 Sekunden); die Empfindlichkeits-Stufen ändern daran nichts.
        ...(cfg.stilleMs ? { realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: cfg.stilleMs } } } : {}),
      },
      callbacks: {
        onopen: () => {},
        onmessage: (m: LiveServerMessage) => {
          // Verbrauch (04.12.2026): Das Modell meldet ihn je Antwort; das Relais zählt je Lauf zusammen.
          const verbrauch = verbrauchAusMeldung(m.usageMetadata);
          if (verbrauch) ev.onUsage?.(verbrauch);
          const sc = m.serverContent;
          if (sc) {
            for (const p of sc.modelTurn?.parts ?? []) {
              if (p.inlineData?.data) ev.onAudio(Buffer.from(p.inlineData.data, "base64"));
            }
            if (sc.inputTranscription?.text) ev.onInputText(sc.inputTranscription.text);
            if (sc.outputTranscription?.text) ev.onOutputText(sc.outputTranscription.text);
            if (sc.interrupted) ev.onInterrupted();
            if (sc.turnComplete) ev.onTurnComplete();
          }
          if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) {
            ev.onResumptionHandle(m.sessionResumptionUpdate.newHandle);
          }
          if (m.goAway) ev.onGoAway();
          const calls = m.toolCall?.functionCalls;
          if (calls?.length) {
            ev.onToolCall(calls.map((c) => ({ id: c.id, name: c.name ?? "", args: (c.args ?? {}) as Record<string, unknown> })));
          }
        },
        onerror: (e) => ev.onError(e instanceof Error ? e : new Error(String((e as { message?: string })?.message ?? e))),
        onclose: (e) => {
          if (!closedByUs) ev.onClose(`${e?.code ?? ""} ${e?.reason ?? ""}`.trim());
        },
      },
    });
    let session: Awaited<typeof verbinden>;
    try {
      session = await Promise.race([frist, verbinden]);
    } finally {
      if (timer) clearTimeout(timer);
    }
    const up: Upstream = {
      sendAudio: (pcm) => session.sendRealtimeInput({ audio: { data: pcm.toString("base64"), mimeType: "audio/pcm;rate=16000" } }),
      sendText: (text, turnComplete) => session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete }),
      sendHistory: (turns) =>
        session.sendClientContent({ turns: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })), turnComplete: false }),
      sendToolResponse: (responses) =>
        session.sendToolResponse({ functionResponses: responses.map((r) => ({ id: r.id, name: r.name, response: r.response })) }),
      close: () => {
        closedByUs = true;
        try {
          session.close();
        } catch {
          /* schon zu */
        }
      },
    };
    return up;
  };
}

function realDeps(): LiveDeps {
  return {
    connect: createVertexLiveConnector(),
    loadSim: (uid, simId) => getSimulation(uid, simId),
    // Paket 2, C3 (12.11.2026): Das Relais schreibt nur seine Änderung auf den frisch gelesenen Lauf.
    updateSim: (uid, simId, mutate) => updateSimulation(uid, simId, mutate),
    loadScenario: (uid, scenarioId, oid) => getScenarioForUser(uid, scenarioId, oid),
    // Torwächter (01.11.2026): Ende nur, wenn die Endbedingung wirklich erfüllt ist.
    endePruefen: (scenario, turns, ende) => pruefeEnde({ scenario, turns, ende }),
    loadSpielbuch: (scenario) => ensureSpielbuch(scenario),
    // Paket 2, C7: Ist der Beobachter ausgeschaltet, fehlt er ganz. So heißt „keine Beobachtung“ im Relais immer
    // Ausfall (Frist oder Fehler) und landet im Protokoll.
    regie: coachRegieOn() ? (scenario, turns, bisher) => beobachteRegie({ scenario, turns, bisher }) : undefined,
    endeOn: coachEndeOn(),
    stilleMs: coachLiveStilleMs(),
    // „denkt nach“ erst zeigen, wenn die Stille fast reicht. Sonst spränge die Anzeige in jeder Denkpause um.
    denkStilleMs: Math.max(DENK_STILLE_MS, (coachLiveStilleMs() ?? 0) - 300),
    budget: async (a) => ({ allowed: (await checkAndConsumeBudget(a)).allowed }),
    // A4 (31.10.2026): derselbe Schalter wie in den API-Routen, hier mit der Kennung aus der Karte.
    kiAusMeldung: async (oid) => ((await kiSchalterAus(oid, "/api/simulation/live/ws")) ? KI_AUS_TEXT : null),
    // Paket 4, S24: derselbe Zählpunkt wie in den Routen (eine Protokollzeile, ohne Nutzertext).
    zaehlpunkt: (schritt, meta) => zaehlpunkt(schritt, meta.scenarioId, meta.weg),
    now: () => Date.now(),
    log: (level, msg, meta) => logger[level](`[live] ${msg}`, meta),
    model: coachLiveModel(),
  };
}

/** Erste Nachricht eines frischen Sockets: die Karte. Dann läuft die Sitzung. */
export async function acceptLiveSocket(ws: LiveSocket, deps: LiveDeps = realDeps()): Promise<void> {
  // Paket 2, C36 (12.11.2026): error-Hörer zuerst, wie der close-Hörer. Ohne ihn wirft ein kaputter Frame eines
  // noch unangemeldeten Sockets im Prozess (mit ws nachgestellt: „Invalid WebSocket frame“ als uncaughtException).
  // Sobald die Sitzung läuft, protokolliert ihr eigener Hörer.
  let sitzungLaeuft = false;
  ws.on("error", (e) => {
    if (!sitzungLaeuft) logger.warn("[live] ws-error vor der Karte", { err: e instanceof Error ? e.message : String(e) });
  });
  // Paket 4 (12.11.2026): Das `hello` trägt neben der Karte den Wunsch, dass die Rolle hörbar eröffnet (S1).
  const hallo = await new Promise<{ ticket: string; eroeffnung: boolean } | null>((resolve) => {
    // C36 (Rest): Nach der ersten Nachricht (oder dem Ablauf der Frist) hängen beide Hörer wieder ab. Vorher blieb der
    // Hallo-Hörer für die ganze Sitzung am Socket und lief bei jedem Audio-Frame mit.
    const fertig = (wert: { ticket: string; eroeffnung: boolean } | null) => {
      clearTimeout(timer);
      ws.removeListener?.("message", erste);
      ws.removeListener?.("close", zu);
      resolve(wert);
    };
    const erste = (data: Buffer | ArrayBuffer | Buffer[] | string, isBinary: boolean) => {
      if (isBinary) return fertig(null);
      try {
        const raw = Buffer.isBuffer(data) ? data.toString("utf8") : Array.isArray(data) ? Buffer.concat(data).toString("utf8") : typeof data === "string" ? data : Buffer.from(data).toString("utf8");
        const msg = JSON.parse(raw) as { t?: string; ticket?: string; eroeffnung?: unknown };
        fertig(msg.t === "hello" && typeof msg.ticket === "string" ? { ticket: msg.ticket, eroeffnung: msg.eroeffnung === true } : null);
      } catch {
        fertig(null);
      }
    };
    const zu = () => fertig(null);
    const timer = setTimeout(() => fertig(null), HELLO_TIMEOUT_MS);
    ws.on("message", erste);
    ws.on("close", zu);
  });
  const ticket = hallo ? liveTicketStore().redeem(hallo.ticket) : null;
  if (!ticket) {
    if (ws.readyState === WS_OPEN) ws.close(4401, "UNAUTHORIZED");
    return;
  }
  sitzungLaeuft = true;
  await runLiveSession(ws, ticket, deps, { eroeffnung: hallo?.eroeffnung === true });
}

/** Vom Server-Mantel erwartete Form. */
export interface LiveAcceptor {
  accept(ws: LiveSocket): void;
}

export function registerLiveAccept(): void {
  const g = globalThis as typeof globalThis & { __coachLive?: LiveAcceptor };
  if (g.__coachLive) return;
  g.__coachLive = {
    accept: (ws) => {
      void acceptLiveSocket(ws).catch((e) => {
        logger.error("[live] accept", { err: e instanceof Error ? e.message : String(e) });
        try {
          ws.close(1011, "live-failed");
        } catch {
          /* schon zu */
        }
      });
    },
  };
}
