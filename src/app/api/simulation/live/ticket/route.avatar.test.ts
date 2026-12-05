import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Avatar-Probe (05.12.2026): Die Karten-Route setzt ein Gesicht nur, wenn drei Dinge zusammenkommen: der Schalter
 * COACH_AVATAR steht nicht auf `off`, ein Betreiber-Konto (ADMIN_EMAILS) und der Wunsch des Browsers. Das Gesicht wählt der Server
 * zur Stimme der Rolle. Die Betreiber-Prüfung und die Zuordnung sind echt; ersetzt sind Anmeldung, Lauf und Laden.
 */
const h = vi.hoisted(() => ({ email: "chef@example.com" as string | null, issue: vi.fn(() => "karte"), liveVoice: "Gacrux" }));

vi.mock("@/lib/api-auth", () => ({ requireAuth: async () => ({ uid: "u1", email: h.email, oid: "oid-1" }) }));
vi.mock("@/lib/server/credits/entitlement", () => ({ kiSchalterBlockt: async () => null }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: () => null }));
vi.mock("@/lib/logger", () => ({ logger: { api: vi.fn(), apiError: vi.fn(), warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/server/live/live-accept", () => ({ liveConfigured: () => true, registerLiveAccept: vi.fn() }));
vi.mock("@/lib/server/live/ticket-store", () => ({ liveTicketStore: () => ({ issue: h.issue }) }));
vi.mock("@/lib/server/live/sprachaufnahme-gate", () => ({ sprachaufnahmeEinwilligungFehlt: async () => false }));
vi.mock("@/lib/server/simulation-store", () => ({
  SIM_MAX_USER_TURNS: 30,
  countUserTurns: () => 0,
  getSimulation: async () => ({ scenarioId: "sc-1", status: "active", closedByTime: false, turns: [] }),
}));
vi.mock("@/lib/server/scenario-store", () => ({
  getScenarioForUser: async () => ({ id: "sc-1", persona: { name: "Katja Brenner", voice: "female", liveVoice: h.liveVoice } }),
}));

import { POST } from "./route";

const karte = (body: Record<string, unknown>) =>
  POST(new NextRequest("http://localhost/api/simulation/live/ticket", { method: "POST", body: JSON.stringify({ simId: "sim-12345678", ...body }), headers: { "content-type": "application/json" } }));
const ausgestellt = () => (h.issue.mock.calls[0] as unknown[] | undefined)?.[0] as Record<string, unknown> | undefined;

beforeEach(() => {
  process.env.SIMULATION_ENABLED = "on";
  process.env.COACH_LIVE = "all";
  process.env.ADMIN_EMAILS = "chef@example.com";
  delete process.env.COACH_AVATAR;
  h.email = "chef@example.com";
  h.liveVoice = "Gacrux";
  h.issue.mockClear();
});

afterEach(() => {
  for (const k of ["SIMULATION_ENABLED", "COACH_LIVE", "ADMIN_EMAILS", "COACH_AVATAR"]) delete process.env[k];
});

describe("Karte mit Gesicht", () => {
  it("Betreiber-Konto, Schalter an, Wunsch da: Die Karte trägt das Gesicht zur Stimme der Rolle", async () => {
    const res = await karte({ avatar: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, ticket: "karte", voice: "Gacrux", avatar: "Vera" });
    expect(ausgestellt()).toMatchObject({ uid: "u1", simId: "sim-12345678", avatar: "Vera" });
  });

  it("ohne Wunsch bleibt es beim Ton, auch für das Betreiber-Konto", async () => {
    const res = await karte({});
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect("avatar" in body).toBe(false);
    expect("avatar" in (ausgestellt() ?? {})).toBe(false);
  });

  it("ein anderes Konto bekommt kein Gesicht, auch wenn der Browser darum bittet", async () => {
    h.email = "lernende@example.com";
    const body = await (await karte({ avatar: true })).json();
    expect(body.ok).toBe(true);
    expect("avatar" in body).toBe(false);
    expect("avatar" in (ausgestellt() ?? {})).toBe(false);
  });

  it("Schalter auf `off`: kein Gesicht, für niemanden", async () => {
    process.env.COACH_AVATAR = "off";
    const body = await (await karte({ avatar: true })).json();
    expect(body.ok).toBe(true);
    expect("avatar" in body).toBe(false);
    expect("avatar" in (ausgestellt() ?? {})).toBe(false);
  });

  it("den Namen des Gesichts kann der Browser nicht bestimmen", async () => {
    const res = await karte({ avatar: "Ben" });
    expect(res.status).toBe(400);
    expect(h.issue).not.toHaveBeenCalled();
  });
});
