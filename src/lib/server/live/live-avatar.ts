import "server-only";

import WebSocket from "ws";
import { vertexHost } from "@/ai/gemini-backend";
import { vertexZugangsKopf } from "@/lib/server/claude-vertex";
import { coachLiveLocation } from "@/lib/simulation/flags";
import { verbrauchAusMeldung } from "@/lib/simulation/live-kosten";
import { ENDE_WERKZEUG, type ConnectUpstream, type Upstream, type UpstreamConfig, type UpstreamEvents } from "./live-session";

/**
 * Avatar-Probe (Owner-Ja 05.12.2026): Anschluss an Googles Live Avatar. Eigener Weg neben dem Tonweg
 * (`createVertexLiveConnector`), damit der normale Betrieb unberührt bleibt: Er greift nur, wenn die Karte ein Gesicht
 * trägt (`cfg.avatar`), und das stellt nur die Karten-Route für Betreiber-Konten aus.
 *
 * Roher WebSocket statt SDK: Die eingebaute SDK-Fassung kennt `avatar_config` nicht. Geprüft am 05.12.2026 gegen die
 * Mehrfachregion „eu“: Mit `response_modalities: ["VIDEO"]` und `avatar_config.avatar_name` liefert das Live-Modell
 * statt Ton MP4-Stücke (H.264 704 x 1280, 24 Bilder je Sekunde, dazu AAC-Ton) in `serverContent.modelTurn.parts[]
 * .inlineData`, durchgehend, auch im Zuhören. Mitschriften, Unterbrechen, Werkzeuge, Wiederaufnahme und das gleitende
 * Fenster gehen wie im Tonweg.
 */

const CONNECT_TIMEOUT_MS = 20_000;

/** PURE (getestet): Einrichtungs-Nachricht an das Live-Modell; dieselben Vorgaben wie der Tonweg, dazu das Gesicht. */
export function avatarSetup(cfg: UpstreamConfig, project: string, location: string): Record<string, unknown> {
  return {
    setup: {
      model: `projects/${project}/locations/${location}/publishers/google/models/${cfg.model}`,
      generation_config: {
        response_modalities: ["VIDEO"],
        speech_config: { voice_config: { prebuilt_voice_config: { voice_name: cfg.voice } }, language_code: cfg.languageCode },
      },
      avatar_config: { avatar_name: cfg.avatar },
      system_instruction: { parts: [{ text: cfg.systemInstruction }] },
      input_audio_transcription: {},
      output_audio_transcription: {},
      session_resumption: cfg.resumeHandle ? { handle: cfg.resumeHandle } : {},
      context_window_compression: { sliding_window: {} },
      ...(cfg.endeWerkzeug
        ? {
            tools: [
              {
                function_declarations: [
                  {
                    name: ENDE_WERKZEUG,
                    description:
                      "Beendet das Gespräch, NACHDEM du dich verabschiedet hast und eine Endbedingung erfüllt ist. grund: ein Satz, warum. ergebnis: ziel (Ergebnis erreicht), verabschiedung (das Gegenüber hat beendet) oder abbruch (du brichst nach einem Eskalations-Trigger ab).",
                    parameters: {
                      type: "OBJECT",
                      properties: {
                        grund: { type: "STRING", description: "Ein Satz, warum das Gespräch zu Ende ist." },
                        ergebnis: { type: "STRING", enum: ["ziel", "verabschiedung", "abbruch"] },
                      },
                      required: ["grund", "ergebnis"],
                    },
                  },
                ],
              },
            ],
          }
        : {}),
      ...(cfg.stilleMs ? { realtime_input_config: { automatic_activity_detection: { silence_duration_ms: cfg.stilleMs } } } : {}),
    },
  };
}

type Roh = Record<string, unknown>;
const obj = (x: unknown): Roh | null => (x && typeof x === "object" ? (x as Roh) : null);

/**
 * PURE (getestet): verteilt eine Meldung des Live-Modells an die Ereignisse des Relais. Video-Stücke gehen an
 * `onVideo`; käme doch reiner Ton, geht er wie im Tonweg an `onAudio`. Rückgabe true, wenn es die Bestätigung der
 * Einrichtung war.
 */
export function avatarMeldung(m: Roh, ev: UpstreamEvents): boolean {
  if (m.setupComplete) return true;
  const u = obj(m.usageMetadata);
  if (u) {
    // Der rohe Anschluss nennt die Antwort „candidates“, das SDK „response“.
    const verbrauch = verbrauchAusMeldung({
      promptTokenCount: u.promptTokenCount as number | undefined,
      promptTokensDetails: u.promptTokensDetails as never,
      responseTokenCount: (u.responseTokenCount ?? u.candidatesTokenCount) as number | undefined,
      responseTokensDetails: (u.responseTokensDetails ?? u.candidatesTokensDetails) as never,
      toolUsePromptTokenCount: u.toolUsePromptTokenCount as number | undefined,
      thoughtsTokenCount: u.thoughtsTokenCount as number | undefined,
    });
    if (verbrauch) ev.onUsage?.(verbrauch);
  }
  const sc = obj(m.serverContent);
  if (sc) {
    const parts = (obj(sc.modelTurn)?.parts as unknown[] | undefined) ?? [];
    for (const p of parts) {
      const d = obj(obj(p)?.inlineData);
      if (!d || typeof d.data !== "string" || !d.data) continue;
      const buf = Buffer.from(d.data, "base64");
      if (String(d.mimeType ?? "").startsWith("video")) ev.onVideo?.(buf);
      else ev.onAudio(buf);
    }
    const ein = obj(sc.inputTranscription)?.text;
    if (typeof ein === "string" && ein) ev.onInputText(ein);
    const aus = obj(sc.outputTranscription)?.text;
    if (typeof aus === "string" && aus) ev.onOutputText(aus);
    if (sc.interrupted) ev.onInterrupted();
    if (sc.turnComplete) ev.onTurnComplete();
  }
  const marke = obj(m.sessionResumptionUpdate);
  if (marke?.resumable && typeof marke.newHandle === "string" && marke.newHandle) ev.onResumptionHandle(marke.newHandle);
  if (m.goAway) ev.onGoAway();
  const calls = obj(m.toolCall)?.functionCalls as unknown[] | undefined;
  if (calls?.length) {
    ev.onToolCall(
      calls.map((c) => {
        const o = obj(c) ?? {};
        return { id: typeof o.id === "string" ? o.id : undefined, name: String(o.name ?? ""), args: (obj(o.args) ?? {}) as Record<string, unknown> };
      })
    );
  }
  return false;
}

/** Anschluss an Googles Live Avatar. Löst erst auf, wenn die Einrichtung bestätigt ist (wie der Tonweg). */
export function createVertexAvatarConnector(): ConnectUpstream {
  return async (cfg, ev) => {
    const project = (process.env.VERTEX_PROJECT ?? "").trim();
    if (!project) throw new Error("VERTEX_PROJECT fehlt (Avatar-Probe)");
    if (!cfg.avatar) throw new Error("Avatar-Anschluss ohne Gesicht");
    const location = coachLiveLocation();
    // Die Zugangs-Kopfzeile des Dienstkontos baut nur `claude-vertex.ts` (ein Ort für das Token, nie im Protokoll).
    const headers = await vertexZugangsKopf();
    const url = `wss://${vertexHost(location)}/ws/google.cloud.aiplatform.v1beta1.LlmBidiService/BidiGenerateContent`;
    const ws = new WebSocket(url, { headers });
    let closedByUs = false;
    let bereit = false;
    const senden = (m: Roh) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
    };

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        closedByUs = true;
        try {
          ws.terminate();
        } catch {
          /* schon zu */
        }
        reject(new Error("Avatar-Verbindung: keine Antwort in 20 s"));
      }, CONNECT_TIMEOUT_MS);
      const scheitern = (grund: string) => {
        if (bereit) return;
        clearTimeout(timer);
        reject(new Error(`Avatar-Verbindung: ${grund}`));
      };
      ws.on("open", () => senden(avatarSetup(cfg, project, location)));
      ws.on("unexpected-response", (_req, res) => scheitern(`HTTP ${res.statusCode}`));
      ws.on("error", (e) => {
        if (bereit) ev.onError(e instanceof Error ? e : new Error(String(e)));
        else scheitern(e instanceof Error ? e.message : String(e));
      });
      ws.on("close", (code, reason) => {
        // Der Grund kommt von Google (z. B. „Unsupported avatar name“), nie aus dem Gespräch.
        const text = `${code} ${String(reason ?? "").slice(0, 200)}`.trim();
        if (!bereit) return scheitern(text);
        if (!closedByUs) ev.onClose(text);
      });
      ws.on("message", (data: Buffer | ArrayBuffer | Buffer[]) => {
        let m: Roh;
        try {
          const raw = Buffer.isBuffer(data) ? data : Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);
          m = JSON.parse(raw.toString("utf8")) as Roh;
        } catch {
          return;
        }
        if (avatarMeldung(m, ev) && !bereit) {
          bereit = true;
          clearTimeout(timer);
          resolve();
        }
      });
    });

    const up: Upstream = {
      sendAudio: (pcm) => senden({ realtime_input: { audio: { data: pcm.toString("base64"), mime_type: "audio/pcm;rate=16000" } } }),
      sendText: (text, turnComplete) => senden({ client_content: { turns: [{ role: "user", parts: [{ text }] }], turn_complete: turnComplete } }),
      sendHistory: (turns) => senden({ client_content: { turns: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })), turn_complete: false } }),
      sendToolResponse: (responses) => senden({ tool_response: { function_responses: responses.map((r) => ({ id: r.id, name: r.name, response: r.response })) } }),
      close: () => {
        closedByUs = true;
        try {
          ws.close();
        } catch {
          /* schon zu */
        }
      },
    };
    return up;
  };
}
