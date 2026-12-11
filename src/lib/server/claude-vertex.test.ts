import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("google-auth-library", () => ({
  GoogleAuth: class {
    async getClient() {
      return { getAccessToken: async () => ({ token: "t" }) };
    }
  },
}));

import { cacheAbgelehnt, claudeStrom, stromKoerper } from "./claude-vertex";

/**
 * 11.12.2026: In sechs von zehn Probeläufen lehnte Vertex die Anfrage über eine Minute lang ab, weil das
 * Zwischenspeichern abgeschaltet sei. Im Gespräch bliebe die Rolle dann stumm. Geprüft wird, dass dieselbe Anfrage
 * sofort ohne Cache-Marken hinausgeht.
 */
const MELDUNG =
  '{"type":"error","error":{"type":"invalid_request_error","message":"messages.2.content.0.text.cache_control: Prompt caching has been disabled for this organization. Please try again without the cache_control parameter."}}';

const anfrage = {
  system: "Du bist die Rolle.",
  messages: [
    { role: "user" as const, content: "(Beginn)" },
    { role: "assistant" as const, content: "Guten Tag." },
    { role: "user" as const, content: "Hallo." },
  ],
};

describe("claudeStrom: Rückfall ohne Zwischenspeicher", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("setzt die Cache-Marken an Anweisung und letztem Beitrag und lässt sie auf Wunsch ganz weg", () => {
    const mit = JSON.stringify(stromKoerper(anfrage, true));
    expect(mit.match(/cache_control/g)?.length).toBe(2);
    const ohne = stromKoerper(anfrage, false);
    expect(JSON.stringify(ohne)).not.toContain("cache_control");
    expect(ohne.messages).toEqual(anfrage.messages);
    expect(ohne.system).toEqual([{ type: "text", text: anfrage.system }]);
  });

  it("erkennt die Ablehnung nur an HTTP 400 mit Hinweis auf den Zwischenspeicher", () => {
    expect(cacheAbgelehnt(400, MELDUNG)).toBe(true);
    expect(cacheAbgelehnt(400, '{"error":{"message":"max_tokens: must be positive"}}')).toBe(false);
    expect(cacheAbgelehnt(429, MELDUNG)).toBe(false);
  });

  it("schickt nach der Ablehnung sofort dieselbe Anfrage ohne Marken und liefert die Antwort", async () => {
    vi.stubEnv("VERTEX_PROJECT", "projekt");
    vi.stubEnv("GOOGLE_SA_KEY_JSON", '{"client_email":"a@b","private_key":"k"}');
    const koerper: string[] = [];
    const strom = () =>
      new Response(
        'data: {"type":"message_start","message":{"usage":{"input_tokens":9}}}\n' +
          'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Guten Tag."}}\n' +
          'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":3}}\n',
        { status: 200 }
      );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        koerper.push(init.body);
        return koerper.length === 1 ? new Response(MELDUNG, { status: 400 }) : strom();
      })
    );
    const r = await claudeStrom({ ...anfrage, model: "claude-sonnet-5-5" });
    expect(r.text).toBe("Guten Tag.");
    expect(koerper.length).toBe(2);
    expect(koerper[0]).toContain("cache_control");
    expect(koerper[1]).not.toContain("cache_control");
  });

  it("wirft weiter bei einem anderen 400, ohne zweiten Versuch", async () => {
    vi.stubEnv("VERTEX_PROJECT", "projekt");
    vi.stubEnv("GOOGLE_SA_KEY_JSON", '{"client_email":"a@b","private_key":"k"}');
    const f = vi.fn(async () => new Response('{"error":{"message":"max_tokens: must be positive"}}', { status: 400 }));
    vi.stubGlobal("fetch", f);
    await expect(claudeStrom({ ...anfrage, model: "claude-sonnet-5-5" })).rejects.toThrow("HTTP 400");
    expect(f).toHaveBeenCalledTimes(1);
  });
});
