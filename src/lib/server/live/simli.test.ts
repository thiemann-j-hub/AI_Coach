import { describe, expect, it, vi } from "vitest";
import { SIMLI_SITZUNG_MAX_S, SIMLI_STILLE_MAX_S, simliSitzung } from "./simli";

/** Avatar-Probe, zweiter Weg (05.12.2026): Sitzungskarte bei Simli holen. Das Netz ist ersetzt. */
const FACE = "14c60d62-6ebf-424d-b626-1f4f91c33b04";
const env = { SIMLI_API_KEY: "schluessel-nur-im-test" };
const antwort = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

describe("simliSitzung", () => {
  it("schickt Gesicht und Dauer, den Schlüssel nur in der Kopfzeile, und liefert die Sitzungskarte", async () => {
    const holen = vi.fn(async () => antwort(200, { session_token: "karte-1", warnings: [] }));
    const r = await simliSitzung(FACE, { env, fetchImpl: holen as unknown as typeof fetch });
    expect(r).toEqual({ ok: true, sessionToken: "karte-1" });
    const [url, init] = holen.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.simli.ai/compose/token");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["x-simli-api-key"]).toBe("schluessel-nur-im-test");
    expect(JSON.parse(String(init.body))).toEqual({ faceId: FACE, handleSilence: true, maxSessionLength: SIMLI_SITZUNG_MAX_S, maxIdleTime: SIMLI_STILLE_MAX_S });
    expect(String(init.body)).not.toContain("schluessel");
  });

  it("ohne Schlüssel fragt es Simli gar nicht", async () => {
    const holen = vi.fn();
    const r = await simliSitzung(FACE, { env: {}, fetchImpl: holen as unknown as typeof fetch });
    expect(r).toEqual({ ok: false, status: 503, grund: "nicht eingerichtet" });
    expect(holen).not.toHaveBeenCalled();
  });

  it("nennt bei einer Ablehnung den Grund von Simli, gekürzt", async () => {
    const holen = vi.fn(async () => antwort(403, { detail: "FACE_NOT_ALLOWED", reason: "x".repeat(500) }));
    const r = await simliSitzung(FACE, { env, fetchImpl: holen as unknown as typeof fetch });
    expect(r).toEqual({ ok: false, status: 403, grund: "FACE_NOT_ALLOWED" });
  });

  it("eine Ablehnung ohne lesbaren Grund nennt nur den Status", async () => {
    const holen = vi.fn(async () => antwort(401, "Unauthorized"));
    expect(await simliSitzung(FACE, { env, fetchImpl: holen as unknown as typeof fetch })).toEqual({ ok: false, status: 401, grund: "HTTP 401" });
  });

  it("eine Antwort ohne Sitzungskarte und ein Netzfehler sind Fehlschläge, kein Absturz", async () => {
    const leer = vi.fn(async () => antwort(200, { warnings: [] }));
    expect(await simliSitzung(FACE, { env, fetchImpl: leer as unknown as typeof fetch })).toMatchObject({ ok: false, status: 502 });
    const netz = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await simliSitzung(FACE, { env, fetchImpl: netz as unknown as typeof fetch })).toEqual({ ok: false, status: 504, grund: "TypeError" });
  });
});
