import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * 06.12.2026, Sprechweg „Kette“: Ein gesprochener Zug streamt die Antwort Satz für Satz (Text und Ton, Ton in
 * Satzreihenfolge), speichert Beitrag und Antwort am frischen Lauf und kürzt eine unterbrochene vorige Antwort auf
 * das, was zu hören war. Nur für Rollenspiele mit langer Rolle.
 */
const h = vi.hoisted(() => ({
  doc: null as null | Record<string, unknown>,
  gespeichert: null as null | { turns: Array<{ role: string; text: string }>; closedByTime?: boolean; timeWarned?: boolean },
  strom: vi.fn(),
  tts: vi.fn(),
  szenario: "sim-ac-nolan",
}));

vi.mock("@/lib/api-auth", () => ({ requireAuth: async () => ({ uid: "u1", email: "a@example.com", oid: "oid-1" }) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => null }));
vi.mock("@/lib/logger", () => ({ logger: { api: vi.fn(), apiError: vi.fn(), warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/server/cost-cap", () => ({ checkAndConsumeBudget: async () => ({ allowed: true }), estimateTokens: () => 1 }));
vi.mock("@/lib/server/credits/entitlement", () => ({ kiSchalterBlockt: async () => null }));
vi.mock("@/lib/server/get-request-locale", () => ({ getApiMessages: () => ({ rateLimited: "x" }) }));
vi.mock("@/lib/server/trichter", () => ({ zaehlpunkt: vi.fn() }));
vi.mock("@/lib/server/scenario-store", async () => {
  const { getScenario } = await import("@/lib/simulation/scenarios");
  return { getScenarioForUser: async () => getScenario(h.szenario) };
});
vi.mock("@/lib/server/azure-tts", () => ({ azureTtsConfigured: () => true, synthesizeTtsMp3: (...a: unknown[]) => h.tts(...a) }));
vi.mock("@/lib/server/claude-vertex", () => ({ claudeStrom: (...a: unknown[]) => h.strom(...a) }));
vi.mock("@/lib/server/simulation-store", () => ({
  SIM_MAX_TURN_CHARS: 1500,
  SIM_MAX_USER_TURNS: 40,
  SIM_TIME_WARN_FRACTION: 0.8,
  countUserTurns: (t: Array<{ role: string }>) => t.filter((x) => x.role === "user").length,
  getSimulation: async () => h.doc,
  updateSimulation: async (_uid: string, _id: string, fn: (lauf: Record<string, unknown>) => unknown) => {
    const lauf = JSON.parse(JSON.stringify(h.doc));
    if (fn(lauf) === false) return lauf;
    h.gespeichert = lauf;
    return lauf;
  },
}));

import { POST } from "./route";

const TS = "2026-12-06T10:00:00.000Z";
const lauf = (turns: Array<{ role: string; text: string }>, mehr: Record<string, unknown> = {}) => ({
  id: "sim-12345678",
  uid: "u1",
  scenarioId: "sim-ac-nolan",
  status: "active",
  createdAt: new Date().toISOString(),
  turns: turns.map((t) => ({ ...t, ts: TS })),
  ...mehr,
});

async function zug(body: Record<string, unknown>) {
  const res = await POST(
    new NextRequest("http://localhost/api/simulation/sprechzug", {
      method: "POST",
      body: JSON.stringify({ simId: "sim-12345678", ...body }),
      headers: { "content-type": "application/json" },
    })
  );
  if (!(res.headers.get("content-type") ?? "").includes("text/event-stream")) return { res, ereignisse: [] as Array<Record<string, unknown>> };
  const text = await res.text();
  const ereignisse = text
    .split("\n\n")
    .filter((b) => b.startsWith("data:"))
    .map((b) => JSON.parse(b.slice(5)) as Record<string, unknown>);
  return { res, ereignisse };
}

beforeEach(() => {
  process.env.SIMULATION_ENABLED = "on";
  h.szenario = "sim-ac-nolan";
  h.gespeichert = null;
  h.strom.mockReset();
  h.tts.mockReset();
  h.tts.mockImplementation(async (p: { text: string }) => new TextEncoder().encode("mp3:" + p.text));
  h.strom.mockImplementation(async (p: { onText?: (s: string) => void; model: string }) => {
    for (const s of ["Nein, so war es nicht. ", "Genehmigt waren zwölf Stellen. ", "Dann kam der Stopp."]) p.onText?.(s);
    return { text: "Nein, so war es nicht. Genehmigt waren zwölf Stellen. Dann kam der Stopp.", ersterTextMs: 600, ms: 1200, stop: "end_turn", tokens: {}, model: p.model, region: "eu" };
  });
  h.doc = lauf([{ role: "persona", text: "Guten Tag. Sie wollten mich sprechen." }]);
});

afterEach(() => {
  delete process.env.SIMULATION_ENABLED;
});

describe("Sprechzug /api/simulation/sprechzug", () => {
  it("streamt jeden Satz als Text und als Ton in Satzreihenfolge und speichert Beitrag und Antwort", async () => {
    const { res, ereignisse } = await zug({ message: "Ihnen waren zehn Stellen zugesagt, richtig?" });
    expect(res.status).toBe(200);
    const saetze = ereignisse.filter((e) => e.t === "satz");
    const toene = ereignisse.filter((e) => e.t === "ton");
    expect(saetze.map((e) => e.text)).toEqual(["Nein, so war es nicht.", "Genehmigt waren zwölf Stellen.", "Dann kam der Stopp."]);
    expect(toene.map((e) => e.i)).toEqual([0, 1, 2]);
    expect(Buffer.from(String(toene[0].b64), "base64").toString()).toBe("mp3:Nein, so war es nicht.");
    const fertig = ereignisse[ereignisse.length - 1];
    expect(fertig.t).toBe("fertig");
    expect(fertig.timeUp).toBe(false);
    expect(h.gespeichert?.turns.map((t) => t.role)).toEqual(["persona", "user", "persona"]);
    expect(h.gespeichert?.turns[2].text).toBe("Nein, so war es nicht. Genehmigt waren zwölf Stellen. Dann kam der Stopp.");
    // Die Anweisung ist die lange Rolle, der Verlauf beginnt mit einer Nachricht der Person.
    const aufruf = h.strom.mock.calls[0][0] as { system: string; messages: Array<{ role: string }> };
    expect(aufruf.system).toContain("DEIN WERDEGANG");
    expect(aufruf.messages[0].role).toBe("user");
  });

  it("ohne Ton kommen nur die Sätze", async () => {
    const { ereignisse } = await zug({ message: "Wie geht es Ihnen?", ton: false });
    expect(ereignisse.some((e) => e.t === "ton")).toBe(false);
    expect(h.tts).not.toHaveBeenCalled();
    expect(ereignisse[ereignisse.length - 1].t).toBe("fertig");
  });

  it("kürzt die unterbrochene vorige Antwort auf das Gehörte, im Verlauf und für die Rolle", async () => {
    h.doc = lauf([
      { role: "persona", text: "Guten Tag. Sie wollten mich sprechen." },
      { role: "user", text: "Wie geht es Ihnen?" },
      { role: "persona", text: "Nicht besonders gut. Die Zusagen gelten nicht mehr. Und die Leute laufen mir weg." },
    ]);
    await zug({ message: "Moment, welche Zusagen meinen Sie?", gehoertSaetze: 1 });
    expect(h.gespeichert?.turns[2].text).toBe("Nicht besonders gut. …");
    const aufruf = h.strom.mock.calls[0][0] as { messages: Array<{ role: string; content: string }> };
    expect(aufruf.messages.map((m) => m.content).join(" | ")).not.toContain("laufen mir weg");
  });

  it("war von der vorigen Antwort nichts zu hören, entfällt sie", async () => {
    h.doc = lauf([
      { role: "persona", text: "Guten Tag. Sie wollten mich sprechen." },
      { role: "user", text: "Wie geht es Ihnen?" },
      { role: "persona", text: "Nicht besonders gut. Die Zusagen gelten nicht mehr." },
    ]);
    await zug({ message: "Entschuldigung, ich wollte noch etwas sagen.", gehoertSaetze: 0 });
    expect(h.gespeichert?.turns.map((t) => t.role)).toEqual(["persona", "user", "user", "persona"]);
  });

  it("ist die Zeit um, verabschiedet sich die Rolle und der Lauf ist zu", async () => {
    h.doc = lauf([{ role: "persona", text: "Guten Tag." }], { createdAt: new Date(Date.now() - 31 * 60_000).toISOString() });
    const { ereignisse } = await zug({ message: "Noch eine Frage." });
    expect(ereignisse[ereignisse.length - 1].timeUp).toBe(true);
    expect(h.gespeichert?.closedByTime).toBe(true);
    const aufruf = h.strom.mock.calls[0][0] as { messages: Array<{ content: string }> };
    expect(aufruf.messages[aufruf.messages.length - 1].content).toContain("Die Zeit ist um");
  });

  it("ein beendeter Lauf nimmt keinen Zug an, ein Rollenspiel ohne lange Rolle auch nicht", async () => {
    h.doc = lauf([{ role: "persona", text: "Guten Tag." }], { closedByTime: true });
    const zu = await zug({ message: "Hallo?" });
    expect(zu.res.status).toBe(409);
    h.doc = lauf([{ role: "persona", text: "Hallo." }]);
    h.szenario = "sim-coaching-morgan";
    const ohne = await zug({ message: "Hallo?" });
    expect(ohne.res.status).toBe(400);
    expect(h.strom).not.toHaveBeenCalled();
  });

  it("scheitert die Rolle, kommt ein Fehler-Ereignis und nichts wird gespeichert", async () => {
    h.strom.mockRejectedValueOnce(new Error("Claude: HTTP 429"));
    const { ereignisse } = await zug({ message: "Wie geht es Ihnen?" });
    expect(ereignisse.map((e) => e.t)).toEqual(["fehler"]);
    expect(h.gespeichert).toBeNull();
  });
});
