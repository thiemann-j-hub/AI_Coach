import { describe, expect, it, vi } from "vitest";
import { avatarMeldung, avatarSetup } from "./live-avatar";
import { ENDE_WERKZEUG, type UpstreamConfig, type UpstreamEvents } from "./live-session";

/**
 * Avatar-Probe (05.12.2026): die beiden reinen Teile des Anschlusses an Googles Live Avatar. Die Formen stammen aus
 * den Messläufen gegen den echten Dienst (Mehrfachregion „eu“, roher WebSocket).
 */
const cfg = (over: Partial<UpstreamConfig> = {}): UpstreamConfig => ({
  model: "gemini-3.8-live",
  voice: "Despina",
  languageCode: "de-DE",
  systemInstruction: "Du bist Merle Jansen.",
  avatar: "Kira",
  ...over,
});

function ereignisse() {
  const ev = {
    onAudio: vi.fn(),
    onVideo: vi.fn(),
    onInputText: vi.fn(),
    onOutputText: vi.fn(),
    onInterrupted: vi.fn(),
    onTurnComplete: vi.fn(),
    onResumptionHandle: vi.fn(),
    onGoAway: vi.fn(),
    onToolCall: vi.fn(),
    onUsage: vi.fn(),
    onClose: vi.fn(),
    onError: vi.fn(),
  };
  return ev as typeof ev & UpstreamEvents;
}

describe("avatarSetup", () => {
  it("verlangt Video statt Ton und nennt Gesicht, Stimme, Sprache und Modell", () => {
    const s = avatarSetup(cfg(), "projekt-1", "eu").setup as Record<string, any>;
    expect(s.model).toBe("projects/projekt-1/locations/eu/publishers/google/models/gemini-3.8-live");
    expect(s.generation_config.response_modalities).toEqual(["VIDEO"]);
    expect(s.generation_config.speech_config).toEqual({ voice_config: { prebuilt_voice_config: { voice_name: "Despina" } }, language_code: "de-DE" });
    expect(s.avatar_config).toEqual({ avatar_name: "Kira" });
    expect(s.system_instruction.parts[0].text).toBe("Du bist Merle Jansen.");
  });

  it("hält die Vorgaben des Tonwegs: Mitschrift beider Seiten, Wiederaufnahme, gleitendes Fenster", () => {
    const s = avatarSetup(cfg(), "p", "eu").setup as Record<string, any>;
    expect(s.input_audio_transcription).toEqual({});
    expect(s.output_audio_transcription).toEqual({});
    expect(s.session_resumption).toEqual({});
    expect(s.context_window_compression).toEqual({ sliding_window: {} });
    expect(s.tools).toBeUndefined();
    expect(s.realtime_input_config).toBeUndefined();
  });

  it("gibt Wiederaufnahme-Marke, Ende-Werkzeug und Stille-Schwelle weiter, wenn sie gesetzt sind", () => {
    const s = avatarSetup(cfg({ resumeHandle: "marke-1", endeWerkzeug: true, stilleMs: 1200 }), "p", "eu").setup as Record<string, any>;
    expect(s.session_resumption).toEqual({ handle: "marke-1" });
    expect(s.tools[0].function_declarations[0].name).toBe(ENDE_WERKZEUG);
    expect(s.tools[0].function_declarations[0].parameters.required).toEqual(["grund", "ergebnis"]);
    expect(s.realtime_input_config).toEqual({ automatic_activity_detection: { silence_duration_ms: 1200 } });
  });
});

describe("avatarMeldung", () => {
  it("meldet die Bestätigung der Einrichtung und sonst nichts", () => {
    const ev = ereignisse();
    expect(avatarMeldung({ setupComplete: {} }, ev)).toBe(true);
    for (const f of Object.values(ev)) expect(f).not.toHaveBeenCalled();
  });

  it("reicht Video-Stücke als Bytes an onVideo; reiner Ton ginge wie im Tonweg an onAudio", () => {
    const ev = ereignisse();
    const video = Buffer.from([0, 0, 0, 28, 0x66, 0x74, 0x79, 0x70]);
    const ton = Buffer.from([1, 2, 3, 4]);
    const war = avatarMeldung(
      {
        serverContent: {
          modelTurn: {
            parts: [
              { inlineData: { mimeType: "video/mp4", data: video.toString("base64") } },
              { inlineData: { mimeType: "audio/pcm;rate=24000", data: ton.toString("base64") } },
              { inlineData: { mimeType: "video/mp4", data: "" } },
              { text: "kein Ton" },
            ],
          },
        },
      },
      ev
    );
    expect(war).toBe(false);
    expect(ev.onVideo).toHaveBeenCalledTimes(1);
    expect(Buffer.compare(ev.onVideo.mock.calls[0][0], video)).toBe(0);
    expect(ev.onAudio).toHaveBeenCalledTimes(1);
    expect(Buffer.compare(ev.onAudio.mock.calls[0][0], ton)).toBe(0);
  });

  it("verteilt Mitschrift, Unterbrechung und Zugende", () => {
    const ev = ereignisse();
    avatarMeldung({ serverContent: { inputTranscription: { text: "Hallo " }, outputTranscription: { text: "Guten Tag." } } }, ev);
    avatarMeldung({ serverContent: { interrupted: true } }, ev);
    avatarMeldung({ serverContent: { turnComplete: true } }, ev);
    expect(ev.onInputText).toHaveBeenCalledWith("Hallo ");
    expect(ev.onOutputText).toHaveBeenCalledWith("Guten Tag.");
    expect(ev.onInterrupted).toHaveBeenCalledTimes(1);
    expect(ev.onTurnComplete).toHaveBeenCalledTimes(1);
  });

  it("zählt den Verbrauch mit den Namen des rohen Anschlusses (candidates), Video getrennt", () => {
    const ev = ereignisse();
    avatarMeldung(
      {
        usageMetadata: {
          promptTokenCount: 5000,
          promptTokensDetails: [
            { modality: "TEXT", tokenCount: 4800 },
            { modality: "AUDIO", tokenCount: 200 },
          ],
          candidatesTokenCount: 62_170,
          candidatesTokensDetails: [
            { modality: "VIDEO", tokenCount: 61_920 },
            { modality: "AUDIO", tokenCount: 250 },
          ],
        },
      },
      ev
    );
    expect(ev.onUsage).toHaveBeenCalledTimes(1);
    expect(ev.onUsage.mock.calls[0][0]).toMatchObject({ textEin: 4800, audioEin: 200, audioAus: 250, videoAus: 61_920 });
  });

  it("reicht Wiederaufnahme-Marke, Ankündigung des Abbaus und Werkzeugaufruf weiter", () => {
    const ev = ereignisse();
    avatarMeldung({ sessionResumptionUpdate: { resumable: true, newHandle: "marke-2" } }, ev);
    avatarMeldung({ sessionResumptionUpdate: { resumable: false, newHandle: "marke-3" } }, ev);
    avatarMeldung({ goAway: { timeLeft: "30s" } }, ev);
    avatarMeldung({ toolCall: { functionCalls: [{ id: "c1", name: ENDE_WERKZEUG, args: { grund: "Einigung", ergebnis: "ziel" } }] } }, ev);
    expect(ev.onResumptionHandle.mock.calls).toEqual([["marke-2"]]);
    expect(ev.onGoAway).toHaveBeenCalledTimes(1);
    expect(ev.onToolCall).toHaveBeenCalledWith([{ id: "c1", name: ENDE_WERKZEUG, args: { grund: "Einigung", ergebnis: "ziel" } }]);
  });
});
