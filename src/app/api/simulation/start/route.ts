import { avatarWege } from "@/lib/simulation/avatar";
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runPersonaOpening } from "@/ai/flows/simulation-persona";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { checkAndConsumeBudget, estimateTokens, isCostCapAdmin, simStartsExceeded, simStartsLimitResponse, simStartsPerDay } from "@/lib/server/cost-cap";
import { getApiMessages } from "@/lib/server/get-request-locale";
import { coachLangrolle, coachLiveEnabledFor, coachRolleFrei, simulationEnabled } from "@/lib/simulation/flags";
import { hatLangeRolle } from "@/ai/flows/simulation-rolle-lang";
import { azureTtsConfigured } from "@/lib/server/azure-tts";
import { getScenarioForUser, hasOpenFreeTestEval } from "@/lib/server/scenario-store";
import { zaehlpunkt } from "@/lib/server/trichter";
import { preflightEntitlement } from "@/lib/server/credits/entitlement";
import { withRetry, timeoutMs } from "@/lib/with-timeout";

const LLM_TIMEOUT_MS = timeoutMs("LLM_TIMEOUT_MS", 45_000);
import {
  countFinishedForScenario,
  createSimulation, countSimulationsStartedToday } from "@/lib/server/simulation-store";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  scenarioId: z.string().min(1).max(100),
  /**
   * Fokus-Retry (D2): EIN Vorsatz aus dem letzten Debrief; optional.
   * Grosszuegig annehmen und serverseitig kappen — ein langer nextStep darf
   * den Retry NIE scheitern lassen (User-Test-Fund 04.08.: 340-Zeichen-Hebel
   * lief in max(300) → 400 → generischer Fehler beim Nutzer).
   */
  focus: z.string().max(2000).optional(),
  /**
   * Gesprächssprache (Synthesia-Muster, Owner-Vorgabe 04.08.): EN/ES/FR/DE.
   * Fehlt sie oder entspricht sie der Autorensprache, eröffnet die statische
   * openingLine; sonst erzeugt die Persona ihre Eröffnung in der Zielsprache.
   */
  locale: z.enum(["de", "en", "es", "fr"]).optional(),
  /** B2: Übungs- (Default) oder Prüfungsmodus. */
  mode: z.enum(["practice", "check"]).optional(),
  /** B2: Härtegrad der Persona (Default standard). */
  hardness: z.enum(["mild", "standard", "hart"]).optional(),
  /** Paket 4, S24 (12.11.2026): gewählter Weg im Briefing. Nur für den Zählpunkt `start`, am Lauf steht er nicht. */
  weg: z.enum(["sprechen", "schreiben"]).optional(),
});

/** Harte Kappe fuer den gespeicherten Fokus (Prompt-Injektion + Doc-Groesse). */
const FOCUS_MAX_CHARS = 300;

/** POST: neue Simulation anlegen — die Persona eröffnet mit ihrer openingLine. */
export async function POST(req: NextRequest) {
  if (!simulationEnabled()) {
    return NextResponse.json(
      { ok: false, code: "SIMULATION_DISABLED" },
      { status: 503 }
    );
  }
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  // Paket 1, C5 (12.11.2026): Begrenzung je Person statt je Adresse (eine Gruppe hinter einer Firmenadresse teilte sich fünf Starts).
  const rl = checkRateLimit(`sim-start:${auth.uid}`, 5, 60_000, getApiMessages(req).rateLimited);
  if (rl) return rl;

  try {
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const scenario = await getScenarioForUser(auth.uid, parsed.data.scenarioId, auth.oid);
    // 06.12.2026: Rollenspiele mit langer Rolle sind vorerst nur für Betreiber-Konten startbar (Schalter COACH_LANGROLLE).
    if (!scenario || (scenario.nurBetreiber && !coachLangrolle(isCostCapAdmin(auth.email)))) {
      return NextResponse.json(
        { ok: false, code: "UNKNOWN_SCENARIO" },
        { status: 404 }
      );
    }
    const lang = hatLangeRolle(scenario);

    // S4-4: Guthaben VOR dem Start prüfen (nur lesen) — leer → 402 mit Hinweis,
    // bevor die Übung beginnt. Rückweg COACH_PREFLIGHT=off.
    // Entscheid 5 (12.11.2026): Steht der freie Testlauf dieses Szenarios noch offen, kostet die Auswertung keinen
    // Credit; dann darf das Gespräch auch mit leerem Guthaben beginnen.
    const freilauf = await hasOpenFreeTestEval(auth.uid, auth.oid, scenario.id).catch(() => false);
    const preflight = freilauf ? null : await preflightEntitlement();
    if (preflight) {
      logger.api("/api/simulation/start", "preflight-blocked", { uid: auth.uid, scenarioId: scenario.id });
      return preflight;
    }

    // Go-Live S3 (15.10.2026): Tagesgrenze je Person (Standard 6 Starts; Admins frei; COACH_SIM_STARTS_PER_DAY=0 aus).
    // Paket 1, C29 (12.11.2026): Die Grenze wird geprüft, BEVOR die Eröffnung in einer anderen Sprache erzeugt wird.
    const startLimit = simStartsPerDay();
    if (startLimit > 0 && !isCostCapAdmin(auth.email)) {
      const startedToday = await countSimulationsStartedToday(auth.uid);
      if (simStartsExceeded(startedToday, startLimit)) {
        logger.api("/api/simulation/start", "daily-starts-blocked", { uid: auth.uid, startedToday, limit: startLimit });
        return simStartsLimitResponse(startLimit);
      }
    }

    // Versuchszählung fuer Historie/Delta (D2) — best effort, blockiert nie.
    let attempt = 1;
    try {
      attempt = (await countFinishedForScenario(auth.uid, scenario.id)) + 1;
    } catch {
      /* Zählung optional */
    }
    const focus = parsed.data.focus?.trim().slice(0, FOCUS_MAX_CHARS) || null;
    const convoLocale = parsed.data.locale ?? scenario.locale;
    const mode = parsed.data.mode ?? "practice";
    const hardness = parsed.data.hardness ?? "standard";

    // Eroeffnung: Autorensprache = statisch (kein LLM-Call); abweichende
    // Gesprächssprache = Persona eröffnet sinngemäß in der Zielsprache.
    let openingText = scenario.personaDna.openingLine;
    if (convoLocale !== scenario.locale) {
      const budget = await checkAndConsumeBudget({
        uid: auth.uid,
        email: auth.email,
        estimatedTokens: estimateTokens(scenario.personaDna.openingLine),
      });
      if (!budget.allowed && budget.response) return budget.response;
      openingText = await withRetry(
        () => runPersonaOpening({ scenario, convoLocale, hardness }),
        { ms: LLM_TIMEOUT_MS, label: "gemini-sim-opening", retries: 1 }
      );
    }

    const simId = crypto.randomUUID();
    const doc = await createSimulation({
      simId,
      uid: auth.uid,
      scenarioId: scenario.id,
      attempt,
      focus,
      convoLocale,
      mode,
      hardness,
      // 06.12.2026: freie Rolle, vorerst nur für Betreiber-Konten (Schalter COACH_ROLLE).
      ...(!lang && coachRolleFrei(isCostCapAdmin(auth.email)) ? { rolle: "frei" as const } : {}),
      // Paket 4 (12.11.2026): Wer mit „Sprechen“ startet, prüft zuerst das Mikrofon. Solange steht die Uhr; sie läuft
      // ab dem ersten Ton der Rolle oder dem ersten eigenen Wort (Relais, Zug-Route), spätestens nach fünf Minuten.
      ...(parsed.data.weg === "sprechen" ? { pauseSince: new Date().toISOString() } : {}),
      openingTurn: {
        role: "persona",
        text: openingText,
        ts: new Date().toISOString(),
      },
    });

    logger.api("/api/simulation/start", "created", {
      uid: auth.uid,
      simId,
      scenarioId: scenario.id,
      attempt,
    });
    // Paket 4, S24: Zählpunkt „Gespräch gestartet“ (ohne Nutzertext).
    zaehlpunkt("start", scenario.id, parsed.data.weg);
    const avatarProbe = avatarWege(isCostCapAdmin(auth.email));
    return NextResponse.json({
      ok: true,
      simulation: {
        id: doc.id,
        scenarioId: doc.scenarioId,
        status: doc.status,
        turns: doc.turns,
        attempt,
        focus,
        mode,
        hardness,
        // W2-1: Client-Uhr rechnet ab createdAt (Server bleibt die Wahrheit).
        createdAt: doc.createdAt,
        // Paket 4, C13: Pausenfelder der Uhr (`gespraechsZeitMs`); ein frischer Lauf hat noch keine Pause.
        pausedMs: doc.pausedMs ?? 0,
        pauseSince: doc.pauseSince ?? null,
        // Paket 4: Erlaubt dieses Szenario das Live-Gespräch? Dann bietet der Browser „Sprechen“ an.
        // 06.12.2026: Rollenspiele mit langer Rolle sprechen über die Kette (Spracherkennung → Sonnet → Stimme); dafür
        // braucht es nur die Sprachdienste, nicht das Live-Modell.
        liveAvailable: lang ? azureTtsConfigured() : coachLiveEnabledFor(scenario.id),
        // Avatar-Probe (05.12.2026): bewegtes Gesicht im Sprachgespräch, nur für Betreiber-Konten (Schalter COACH_AVATAR).
        // `avatarSimli`: Der zweite Weg (Simli) steht nur im Menü, wenn sein Schlüssel in der Umgebung liegt.
        ...(avatarProbe.length ? { avatarAvailable: true, ...(avatarProbe.includes("simli") ? { avatarSimli: true } : {}) } : {}),
        // Freier Probelauf offen: Der Dialog vor der Auswertung nennt dann keinen Credit.
        freeEval: freilauf,
      },
    });
  } catch (err) {
    logger.apiError("/api/simulation/start", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
