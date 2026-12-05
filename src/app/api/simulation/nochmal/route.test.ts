import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { SimulationDoc } from "@/lib/server/simulation-store";

/**
 * „Diese Stelle noch einmal üben“ (Nordskills-Auswertung, Schritt 3, 05.12.2026): Routen-Test. Der echte
 * `simulation-store` läuft gegen einen Speicher im Arbeitsspeicher; die KI ist ersetzt.
 */
const db = await vi.hoisted(async () => (await import("@/test/sim-speicher")).neuerSimSpeicher());
const h = vi.hoisted(() => ({ vergleiche: vi.fn(), budget: vi.fn(), logApi: vi.fn(), email: "chef@example.com" }));

vi.mock("@/lib/cosmos", () => db.cosmos);
vi.mock("@/lib/server/radar-emit", () => ({ deleteCoachMeasurement: async () => undefined }));
vi.mock("@/lib/api-auth", () => ({ requireAuth: async () => ({ uid: "u1", email: h.email, oid: "oid-1" }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => null }));
vi.mock("@/lib/logger", () => ({ logger: { api: h.logApi, apiError: vi.fn(), warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
// Die Betreiber-Prüfung (ADMIN_EMAILS) bleibt echt; nur das Token-Budget ist ersetzt.
vi.mock("@/lib/server/cost-cap", async (original) => ({
  ...(await original<typeof import("@/lib/server/cost-cap")>()),
  checkAndConsumeBudget: (...a: unknown[]) => h.budget(...a),
}));
vi.mock("@/lib/server/credits/entitlement", () => ({ kiSchalterBlockt: async () => null }));
vi.mock("@/lib/server/scenario-store", async () => {
  const { getScenario } = await import("@/lib/simulation/scenarios");
  return { getScenarioForUser: async () => getScenario("sim-coaching-morgan") };
});
vi.mock("@/ai/genkit", () => ({ ai: { generate: vi.fn(), definePrompt: vi.fn() } }));
vi.mock("@/ai/flows/simulation-nochmal", () => ({ vergleicheNochmal: (...a: unknown[]) => h.vergleiche(...a) }));

import { POST } from "./route";

const SIM_ID = "sim-12345678";
const senden = (text: string) =>
  POST(new NextRequest("http://localhost/api/simulation/nochmal", { method: "POST", body: JSON.stringify({ simId: SIM_ID, text }), headers: { "content-type": "application/json" } }));
const lauf = () => db.lauf<SimulationDoc>();
const TURNS = [
  { role: "persona", text: "Hi! Du wolltest mich sprechen?", ts: "t0" },
  { role: "user", text: "Ja. Du machst zu viel selbst.", ts: "t1" },
  { role: "persona", text: "Bis ich das erklärt habe, habe ich es selbst gemacht.", ts: "t2" },
  { role: "user", text: "Das ist aber nicht Deine Aufgabe als Führungskraft.", ts: "t3" },
  { role: "persona", text: "Okay.", ts: "t4" },
];
const HEBEL = "Als Alex ihren Einwand nannte, hast Du belehrt: „Das ist aber nicht Deine Aufgabe als Führungskraft.“ Wirksamer wäre: „Was bräuchtest Du, um es abzugeben?“";
const fertig = (extra: Record<string, unknown> = {}) =>
  db.seed({ status: "finished", turns: TURNS, feedbackJson: { nextStep: HEBEL, summary: "", rubric: [], checkpoints: [] }, debriefJson: { overall: 41, verdict: "failed" }, ...extra });

beforeEach(() => {
  process.env.SIMULATION_ENABLED = "on";
  process.env.ADMIN_EMAILS = "chef@example.com";
  delete process.env.COACH_NOCHMAL;
  h.email = "chef@example.com";
  db.reset();
  for (const m of [h.vergleiche, h.budget, h.logApi]) m.mockReset();
  h.budget.mockResolvedValue({ allowed: true });
  h.vergleiche.mockResolvedValue({ wirksamer: true, besser: "Du fragst jetzt, was sie braucht.", offen: "Offen bleibt der Termin." });
});

afterEach(() => {
  delete process.env.SIMULATION_ENABLED;
  delete process.env.ADMIN_EMAILS;
  delete process.env.COACH_NOCHMAL;
});

describe("POST /api/simulation/nochmal", () => {
  it("vergleicht den neuen Versuch mit der Stelle aus dem gespeicherten Gespräch und speichert ihn am Lauf", async () => {
    fertig();
    const res = await senden("  Was bräuchtest Du, um die Recherche abzugeben?  ");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({ ok: true, frei: 2, versuch: { text: "Was bräuchtest Du, um die Recherche abzugeben?", wirksamer: true, besser: "Du fragst jetzt, was sie braucht." } });
    // Die Stelle sucht der Server selbst: Beitrag 3 der Person, davor der Satz der Rolle.
    expect(h.vergleiche.mock.calls[0][0]).toMatchObject({
      personaName: "Alex Morgan",
      hebel: HEBEL,
      vorher: "Bis ich das erklärt habe, habe ich es selbst gemacht.",
      erster: "Das ist aber nicht Deine Aufgabe als Führungskraft.",
      neu: "Was bräuchtest Du, um die Recherche abzugeben?",
      fruehere: [],
    });
    expect(lauf().nochmal).toMatchObject({ turn: 3, versuche: [{ text: "Was bräuchtest Du, um die Recherche abzugeben?" }] });
    // Punktzahl und Auswertung bleiben, wie sie sind.
    expect(lauf().debriefJson).toEqual({ overall: 41, verdict: "failed" });
    expect(lauf().status).toBe("finished");
    // Protokoll ohne Text der Person und ohne Urteil.
    const zeile = JSON.stringify(h.logApi.mock.calls);
    expect(zeile).not.toContain("Recherche");
    expect(zeile).not.toContain("wirksamer");
  });

  it("höchstens drei neue Versuche; frühere gehen als Einordnung mit", async () => {
    fertig();
    expect((await (await senden("Erster neuer Versuch.")).json()).frei).toBe(2);
    expect((await (await senden("Zweiter neuer Versuch.")).json()).frei).toBe(1);
    expect(h.vergleiche.mock.calls[1][0].fruehere).toEqual(["Erster neuer Versuch."]);
    expect((await (await senden("Dritter neuer Versuch.")).json()).frei).toBe(0);
    const vierter = await senden("Vierter neuer Versuch.");
    expect(vierter.status).toBe(409);
    expect((await vierter.json()).code).toBe("LIMIT");
    expect(h.vergleiche).toHaveBeenCalledTimes(3);
    expect(lauf().nochmal?.versuche).toHaveLength(3);
  });

  it("ohne fertige Auswertung, ohne Stelle oder ohne Lauf gibt es keinen Versuch und keine KI", async () => {
    db.seed({ turns: TURNS });
    expect((await (await senden("Neuer Versuch.")).json()).code).toBe("NOT_FINISHED");
    db.reset();
    fertig({ feedbackJson: { nextStep: "Ohne wörtliches Zitat gibt es keine Stelle." } });
    const ohne = await senden("Neuer Versuch.");
    expect(ohne.status).toBe(409);
    expect((await ohne.json()).code).toBe("NO_SPOT");
    db.reset();
    expect((await senden("Neuer Versuch.")).status).toBe(404);
    expect(h.vergleiche).not.toHaveBeenCalled();
    expect(h.budget).not.toHaveBeenCalled();
  });

  it("Schalter: Standard nur Betreiber-Konten; `on` für alle; `off` für niemanden", async () => {
    fertig();
    h.email = "mitglied@example.com";
    const zu = await senden("Neuer Versuch.");
    expect(zu.status).toBe(404);
    expect((await zu.json()).code).toBe("NOT_AVAILABLE");
    process.env.COACH_NOCHMAL = "on";
    expect((await senden("Neuer Versuch.")).status).toBe(200);
    process.env.COACH_NOCHMAL = "off";
    h.email = "chef@example.com";
    expect((await senden("Neuer Versuch.")).status).toBe(404);
  });

  it("scheitert der Vergleich, ist nichts gespeichert und der Versuch nicht verbraucht", async () => {
    fertig();
    h.vergleiche.mockRejectedValue(new Error("503 overloaded"));
    const res = await senden("Neuer Versuch.");
    expect(res.status).toBeGreaterThanOrEqual(500);
    expect(lauf().nochmal).toBeUndefined();
    h.vergleiche.mockResolvedValue({ wirksamer: false, besser: "Noch nicht.", offen: "" });
    expect((await (await senden("Neuer Versuch.")).json()).frei).toBe(2);
  });

  it("zu kurzer Text wird abgelehnt, ein zu langer gekürzt", async () => {
    fertig();
    expect((await senden("a")).status).toBe(400);
    await senden("Wort ".repeat(300));
    expect((h.vergleiche.mock.calls[0][0].neu as string).length).toBeLessThanOrEqual(600);
  });
});
