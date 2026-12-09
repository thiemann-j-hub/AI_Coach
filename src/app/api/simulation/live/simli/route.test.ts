import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SIMLI_MUSTER } from "@/lib/simulation/avatar";

/**
 * Avatar-Probe, zweiter Weg (05.12.2026): Die Route stellt die Sitzungskarte von Simli nur aus, wenn der Schlüssel
 * liegt, das Konto ein Betreiber-Konto ist und der Lauf ein laufendes Sprachgespräch dieses Kontos ist. Betreiber-
 * Prüfung und Gesichterwahl sind echt; ersetzt sind Anmeldung, Lauf und der Abruf bei Simli.
 */
const h = vi.hoisted(() => ({
  email: "chef@example.com" as string | null,
  status: "active",
  liveVoice: "Gacrux",
  /** Zusätze am Szenario (lange Rolle, geliehenes Porträt). */
  zusatz: {} as Record<string, unknown>,
  sitzung: vi.fn(),
  warn: vi.fn(),
  api: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({ requireAuth: async () => ({ uid: "u1", email: h.email, oid: "oid-1" }) }));
vi.mock("@/lib/server/credits/entitlement", () => ({ kiSchalterBlockt: async () => null }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => null }));
vi.mock("@/lib/logger", () => ({ logger: { api: h.api, apiError: vi.fn(), warn: h.warn, info: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/server/live/sprachaufnahme-gate", () => ({ sprachaufnahmeEinwilligungFehlt: async () => false }));
vi.mock("@/lib/server/live/simli", () => ({ simliSitzung: (...a: unknown[]) => h.sitzung(...a) }));
vi.mock("@/lib/server/simulation-store", () => ({
  getSimulation: async () => ({ scenarioId: "sc-1", status: h.status, turns: [] }),
}));
vi.mock("@/lib/server/scenario-store", () => ({
  getScenarioForUser: async () => ({ id: "sc-1", persona: { name: "Katja Brenner", voice: "female", liveVoice: h.liveVoice }, ...h.zusatz }),
}));

import { POST } from "./route";

const karte = (body: Record<string, unknown> = {}) =>
  POST(new NextRequest("http://localhost/api/simulation/live/simli", { method: "POST", body: JSON.stringify({ simId: "sim-12345678", ...body }), headers: { "content-type": "application/json" } }));

beforeEach(() => {
  process.env.SIMULATION_ENABLED = "on";
  process.env.COACH_LIVE = "all";
  process.env.ADMIN_EMAILS = "chef@example.com";
  process.env.SIMLI_API_KEY = "schluessel-nur-im-test";
  delete process.env.COACH_AVATAR;
  delete process.env.SIMLI_FACES;
  h.email = "chef@example.com";
  h.status = "active";
  h.liveVoice = "Gacrux";
  h.zusatz = {};
  for (const m of [h.sitzung, h.warn, h.api]) m.mockReset();
  h.sitzung.mockResolvedValue({ ok: true, sessionToken: "sitzungskarte-1" });
});

afterEach(() => {
  for (const k of ["SIMULATION_ENABLED", "COACH_LIVE", "ADMIN_EMAILS", "SIMLI_API_KEY", "COACH_AVATAR", "SIMLI_FACES", "AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION"]) delete process.env[k];
});

describe("Sitzungskarte von Simli", () => {
  it("Betreiber-Konto mit Schlüssel: Karte, Gesicht zur Stimme der Rolle, nichts davon im Protokoll", async () => {
    const res = await karte();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, sessionToken: "sitzungskarte-1", gesicht: "Sophie" });
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(h.sitzung).toHaveBeenCalledWith(SIMLI_MUSTER.Sophie);
    expect(JSON.stringify(h.api.mock.calls)).not.toContain("sitzungskarte-1");
  });

  it("ein eigenes Gesicht des Szenarios geht vor", async () => {
    const eigen = "0f0e0d0c-1111-2222-3333-444455556666";
    process.env.SIMLI_FACES = JSON.stringify({ "sc-1": eigen });
    expect((await (await karte()).json()).gesicht).toBe("eigen");
    expect(h.sitzung).toHaveBeenCalledWith(eigen);
  });

  it("ein anderes Konto erfährt nicht, dass es die Probe gibt (404), und Simli wird nicht gefragt", async () => {
    h.email = "lernende@example.com";
    const res = await karte();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ ok: false, code: "NOT_AVAILABLE" });
    expect(h.sitzung).not.toHaveBeenCalled();
  });

  it("ohne Schlüssel oder mit COACH_AVATAR=off gibt es den Weg nicht", async () => {
    delete process.env.SIMLI_API_KEY;
    expect((await karte()).status).toBe(404);
    process.env.SIMLI_API_KEY = "x";
    process.env.COACH_AVATAR = "off";
    expect((await karte()).status).toBe(404);
    expect(h.sitzung).not.toHaveBeenCalled();
  });

  it("lange Rolle (Sprechweg Kette): Karte auch ohne Live-Schalter, Gesicht nach dem geliehenen Porträt", async () => {
    process.env.COACH_LIVE = "off";
    process.env.AZURE_SPEECH_KEY = "nur-im-test";
    process.env.AZURE_SPEECH_REGION = "westeurope";
    h.zusatz = { rolleLang: { ansprache: "", rolle: "", verhalten: [] }, portraitVon: "sim-critique-vance" };
    const res = await karte();
    expect(res.status).toBe(200);
    expect((await res.json()).gesicht).toBe("Hank");
    expect(h.sitzung).toHaveBeenCalledWith(SIMLI_MUSTER.Hank);
  });

  it("lange Rolle ohne eingerichtete Sprachdienste: kein Gesicht (404 LIVE_OFF)", async () => {
    h.zusatz = { rolleLang: { ansprache: "", rolle: "", verhalten: [] } };
    const res = await karte();
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("LIVE_OFF");
    expect(h.sitzung).not.toHaveBeenCalled();
  });

  it("ohne Live-Schalter gibt es für die übrigen Rollenspiele kein Gesicht (404 LIVE_OFF)", async () => {
    process.env.COACH_LIVE = "off";
    const res = await karte();
    expect(res.status).toBe(404);
    expect(h.sitzung).not.toHaveBeenCalled();
  });

  it("nur für ein laufendes Gespräch", async () => {
    h.status = "finished";
    const res = await karte();
    expect(res.status).toBe(409);
    expect(h.sitzung).not.toHaveBeenCalled();
  });

  it("eine unbekannte Live-Stimme im Szenario bekommt trotzdem ein Gesicht (es gilt die Ersatzstimme der Rolle)", async () => {
    h.liveVoice = "Unbekannt";
    const res = await karte();
    expect(res.status).toBe(200);
    expect(Object.keys(SIMLI_MUSTER)).toContain((await res.json()).gesicht);
  });

  it("lehnt Simli ab, gibt es 502 AVATAR_DOWN; der Grund steht im Protokoll, nicht in der Antwort", async () => {
    h.sitzung.mockResolvedValue({ ok: false, status: 403, grund: "FACE_NOT_ALLOWED" });
    const res = await karte();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false, code: "AVATAR_DOWN" });
    expect(h.warn.mock.calls[0][1]).toMatchObject({ status: 403, grund: "FACE_NOT_ALLOWED" });
  });
});
