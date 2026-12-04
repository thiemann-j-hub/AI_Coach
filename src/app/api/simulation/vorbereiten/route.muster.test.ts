import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Eigener Fall nach dem Muster eines Katalog-Rollenspiels (04.12.2026, Nordskills-Auswertung Schritt 2).
 * Echt ist die Route; gemockt sind Anmeldung, Begrenzung, Guthaben, Generator und Speicher.
 */
const h = vi.hoisted(() => ({ erzeuger: vi.fn(), speichern: vi.fn() }));
vi.mock("@/lib/api-auth", () => ({ requireAuth: async () => ({ uid: "u1", email: "a@example.com", oid: "oid-1" }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => null, rateLimitKey: () => "k" }));
vi.mock("@/lib/server/cost-cap", () => ({ checkAndConsumeBudget: async () => ({ allowed: true }), estimateTokens: () => 1 }));
vi.mock("@/lib/server/credits/entitlement", () => ({
  creditGateEnabled: () => false,
  reserveEntitlement: vi.fn(),
  settleEntitlement: vi.fn(),
  compensateEntitlement: vi.fn(),
  kiSchalterBlockt: async () => null,
}));
vi.mock("@/lib/logger", () => ({ logger: { api: vi.fn(), apiError: vi.fn(), warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/ai/flows/scenario-generator", async () => {
  const { getScenario } = await import("@/lib/simulation/scenarios");
  return {
    generateScenarioDraft: async (args: { id: string }) => {
      h.erzeuger(args);
      return { ...getScenario("sim-coaching-morgan")!, id: args.id };
    },
  };
});
vi.mock("@/lib/server/scenario-store", () => ({
  PRIVATE_SCENARIO_PREFIX: "ws-mein-",
  listPrivateScenarioDocs: async () => [],
  deletePrivateScenario: vi.fn(),
  upsertPrivateScenario: async (_uid: string, scenario: { id: string }, opts: unknown) => {
    h.speichern(opts);
    return { id: scenario.id, scenario, expiresAt: "2026-12-12T00:00:00.000Z" };
  },
}));

const BODY = {
  anlass: "Ich verhandle nächste Woche mit einer Einkaufsleiterin über unseren Wartungsvertrag.",
  gegenueber: "Sie nennt ihre Forderung früh und wartet dann auf Zugeständnisse.",
  locale: "de",
};
const vorbereiten = async (zusatz: Record<string, unknown>) => {
  const { POST } = await import("./route");
  const res = await POST(
    new NextRequest("http://localhost/api/simulation/vorbereiten", { method: "POST", body: JSON.stringify({ ...BODY, ...zusatz }), headers: { "content-type": "application/json" } })
  );
  return { status: res.status, json: await res.json() };
};

beforeEach(() => {
  process.env.SIMULATION_ENABLED = "on";
  h.erzeuger.mockReset();
  h.speichern.mockReset();
});
afterEach(() => {
  delete process.env.SIMULATION_ENABLED;
});

describe("POST /api/simulation/vorbereiten — eigener Fall nach Muster", () => {
  it("mit Muster: Der Erzeuger bekommt das Katalog-Rollenspiel, dessen Kategorie und Stufe, und das Angebot", async () => {
    const angebot = "Wartungsvertrag, 4.800 Euro im Jahr, Laufzeit 24 Monate.";
    const { status, json } = await vorbereiten({ vorlage: "sim-price-marten", angebot });
    expect(status).toBe(200);
    expect(json.scenario.id).toMatch(/^ws-mein-[0-9a-f]{8}$/);
    const args = h.erzeuger.mock.calls[0][0];
    expect(args.vorlage.id).toBe("sim-price-marten");
    expect(args).toMatchObject({ privat: true, category: "vertrieb", difficulty: args.vorlage.difficulty, angebot });
    // Das Angebot geht getrennt an den Erzeuger (eigener Block im Prompt), nicht in den Auftragstext.
    expect(args.brief).not.toContain(angebot);
    expect(h.speichern.mock.calls[0][0]).toMatchObject({ eingabe: { vorlage: "sim-price-marten", angebot } });
  });

  it("ohne Muster bleibt alles wie bisher", async () => {
    expect((await vorbereiten({})).status).toBe(200);
    const args = h.erzeuger.mock.calls[0][0];
    expect(args.vorlage).toBeUndefined();
    expect(args.angebot).toBeUndefined();
    expect(args).toMatchObject({ privat: true, difficulty: 2 });
    expect(h.speichern.mock.calls[0][0].eingabe).not.toHaveProperty("vorlage");
  });

  it("ein unbekanntes Muster oder eines außerhalb des Katalogs wird abgelehnt, bevor etwas gebucht oder erzeugt wird", async () => {
    expect(await vorbereiten({ vorlage: "sim-gibt-es-nicht" })).toMatchObject({ status: 400, json: { code: "UNKNOWN_VORLAGE" } });
    expect((await vorbereiten({ vorlage: "ws-mein-12345678" })).status).toBe(400);
    expect(h.erzeuger).not.toHaveBeenCalled();
  });
});
