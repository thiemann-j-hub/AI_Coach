import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { vergleicheNochmal } from "@/ai/flows/simulation-nochmal";
import type { SimulationFeedbackOutput } from "@/ai/flows/simulation-feedback";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { checkAndConsumeBudget, estimateTokens, isCostCapAdmin } from "@/lib/server/cost-cap";
import { kiSchalterBlockt } from "@/lib/server/credits/entitlement";
import { getApiMessages } from "@/lib/server/get-request-locale";
import { aiErrorResponse } from "@/lib/server/request-id";
import { getScenarioForUser } from "@/lib/server/scenario-store";
import { getSimulation, updateSimulation } from "@/lib/server/simulation-store";
import { simulationEnabled } from "@/lib/simulation/flags";
import { NOCHMAL_MAX_VERSUCHE, NOCHMAL_MAX_ZEICHEN, findeHebelStelle, nochmalErlaubt, nochmalFrei, type NochmalVersuch } from "@/lib/simulation/nochmal";
import { logger } from "@/lib/logger";
import { withRetry } from "@/lib/with-timeout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const requestSchema = z.object({
  simId: z.string().min(8).max(64).regex(/^[A-Za-z0-9-]+$/),
  // Etwas mehr durchlassen und unten kürzen: Ein Ausreißer aus dem Diktat soll den Versuch nicht mit einem Fehler verlieren.
  text: z.string().trim().min(2).max(2_000),
});

/**
 * POST: „Diese Stelle noch einmal üben“ (Nordskills-Auswertung, Schritt 3, 05.12.2026). Körper `{ simId, text }`.
 *
 * Die Stelle ist der Beitrag der Person, den der „Größte Hebel“ der fertigen Auswertung wörtlich zitiert; der Server
 * sucht sie selbst im gespeicherten Gespräch (der Browser schickt nur den neuen Text). Ein kurzer Vergleich sagt, was
 * am neuen Versuch besser ist. Gespeichert wird am Lauf (`nochmal`), höchstens drei neue Versuche. Kein Credit, kein
 * neues Urteil: Punktzahl und Auswertung bleiben, wie sie sind.
 * Antwort: `{ ok: true, versuch, frei }`. 409 mit Code, wenn es keine Auswertung, keine Stelle oder keinen Versuch mehr gibt.
 */
export async function POST(req: NextRequest) {
  if (!simulationEnabled()) {
    return NextResponse.json({ ok: false, code: "SIMULATION_DISABLED" }, { status: 503 });
  }
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const rl = checkRateLimit(`sim-nochmal:${auth.uid}`, 8, 60_000, getApiMessages(req).rateLimited);
  if (rl) return rl;
  // Schalter COACH_NOCHMAL: bis zur Freigabe durch den Owner nur für Betreiber-Konten.
  if (!nochmalErlaubt(isCostCapAdmin(auth.email))) {
    return NextResponse.json({ ok: false, code: "NOT_AVAILABLE" }, { status: 404 });
  }
  const ki = await kiSchalterBlockt("/api/simulation/nochmal");
  if (ki) return ki;

  try {
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
    }
    const { simId } = parsed.data;
    const text = parsed.data.text.slice(0, NOCHMAL_MAX_ZEICHEN).trim();

    const doc = await getSimulation(auth.uid, simId);
    if (!doc) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    const fb = doc.feedbackJson as SimulationFeedbackOutput | null | undefined;
    if (doc.status !== "finished" || !fb?.nextStep?.trim()) {
      return NextResponse.json({ ok: false, code: "NOT_FINISHED" }, { status: 409 });
    }
    if (nochmalFrei(doc.nochmal) <= 0) {
      return NextResponse.json({ ok: false, code: "LIMIT", frei: 0 }, { status: 409 });
    }
    // Das Szenario kann inzwischen fehlen (privates Gespräch abgelaufen); dann heißt die Rolle neutral.
    const scenario = await getScenarioForUser(auth.uid, doc.scenarioId, auth.oid);
    const personaName = scenario?.personaDna.name ?? (doc.convoLocale === "en" ? "your counterpart" : "Dein Gegenüber");
    const stelle = findeHebelStelle(fb.nextStep, doc.turns, scenario?.personaDna.name ?? null);
    if (!stelle) return NextResponse.json({ ok: false, code: "NO_SPOT" }, { status: 409 });

    const budget = await checkAndConsumeBudget({
      uid: auth.uid,
      email: auth.email,
      estimatedTokens: estimateTokens(`${fb.nextStep}\n${stelle.vorher ?? ""}\n${stelle.erster}`, text),
    });
    if (!budget.allowed && budget.response) return budget.response;

    const fruehere = doc.nochmal?.turn === stelle.turn ? doc.nochmal.versuche.map((v) => v.text) : [];
    const urteil = await withRetry(
      () =>
        vergleicheNochmal({
          personaName,
          hebel: fb.nextStep,
          vorher: stelle.vorher ?? "",
          erster: stelle.erster,
          neu: text,
          fruehere,
          lang: doc.convoLocale ?? scenario?.locale ?? "de",
        }),
      { ms: 25_000, label: "gemini-sim-nochmal", retries: 0 }
    );

    const versuch: NochmalVersuch = { text, besser: urteil.besser, offen: urteil.offen, wirksamer: urteil.wirksamer, at: new Date().toISOString() };
    const st = { gespeichert: false, zahl: 0 };
    const saved = await updateSimulation(auth.uid, simId, (d) => {
      st.gespeichert = false;
      if (d.status !== "finished") return false;
      // Die Stelle gehört zur Auswertung dieses Laufs; nach einer neuen Auswertung (andere Stelle) beginnt die Zählung neu.
      const stand = d.nochmal?.turn === stelle.turn ? d.nochmal : { turn: stelle.turn, versuche: [] };
      if (stand.versuche.length >= NOCHMAL_MAX_VERSUCHE) return false;
      stand.versuche = [...stand.versuche, versuch];
      d.nochmal = stand;
      st.gespeichert = true;
      st.zahl = stand.versuche.length;
    });
    if (!saved) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    if (!st.gespeichert) {
      // Zwei Fenster zugleich: der vierte Versuch kam durch die Prüfung oben, gespeichert wird er nicht.
      return NextResponse.json({ ok: false, code: "LIMIT", frei: nochmalFrei(saved.nochmal) }, { status: 409 });
    }
    // Ohne Nutzertext und ohne Urteil (Vertrag vom 30.11.2026: technische Protokolle tragen keine Ergebnisse).
    logger.api("/api/simulation/nochmal", "ok", { uid: auth.uid, simId, versuch: st.zahl });
    return NextResponse.json({ ok: true, versuch, frei: NOCHMAL_MAX_VERSUCHE - st.zahl });
  } catch (err) {
    return aiErrorResponse(err, req, "/api/simulation/nochmal");
  }
}
