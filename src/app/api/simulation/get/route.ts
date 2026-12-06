import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { coachLiveEnabledFor, simulationEnabled } from "@/lib/simulation/flags";
import { azureTtsConfigured } from "@/lib/server/azure-tts";
import { getSimulation } from "@/lib/server/simulation-store";
import { publicScenario } from "@/lib/simulation/scenarios";
import { getScenarioForUser, hasOpenFreeTestEval } from "@/lib/server/scenario-store";
import { computeDebrief } from "@/lib/simulation/debrief";
import type { SimulationFeedbackOutput } from "@/ai/flows/simulation-feedback";
import { logger } from "@/lib/logger";
import { isCostCapAdmin } from "@/lib/server/cost-cap";
import { avatarWege } from "@/lib/simulation/avatar";
import { nochmalErlaubt } from "@/lib/simulation/nochmal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET ?simId= — Wiederaufnahme/Anzeige (Ownership steckt im Partition-Read). */
export async function GET(req: NextRequest) {
  if (!simulationEnabled()) {
    return NextResponse.json(
      { ok: false, code: "SIMULATION_DISABLED" },
      { status: 503 }
    );
  }
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const simId = req.nextUrl.searchParams.get("simId") ?? "";
  if (!/^[A-Za-z0-9-]{8,64}$/.test(simId)) {
    return NextResponse.json({ ok: false, code: "BAD_SIM_ID" }, { status: 400 });
  }

  try {
    const doc = await getSimulation(auth.uid, simId);
    if (!doc) {
      return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    }

    // Debrief 2.0: Altbestand ohne gespeicherten Debrief wird beim Lesen
    // nachgerechnet (computeDebrief ist pure — gleiche Zahlen wie beim Finish).
    const scenarioFull = await getScenarioForUser(auth.uid, doc.scenarioId, auth.oid);
    let debrief = doc.debriefJson ?? null;
    const fb = doc.feedbackJson as SimulationFeedbackOutput | null | undefined;
    if (!debrief && doc.status === "finished" && fb?.rubric) {
      const scenario = scenarioFull;
      debrief = computeDebrief({
        rubric: fb.rubric.map((r) => ({ key: r.key, label: r.label, score: r.score })),
        checkpoints: (fb.checkpoints ?? []).map((c) => ({ id: c.id, hit: c.hit })),
        passThreshold: scenario?.assessment.passThreshold,
      });
    }

    // W1-7: Szenario-Projektion mitliefern — die eigenständige Auswertungs-
    // Seite (/simulation/[simId]) braucht Titel/Persona ohne Katalog-Fetch.
    // Live-Prüfung 12.11.2026: `liveAvailable` wie in `start` und im Katalog, am Szenario und am Lauf. Sonst fehlte
    // beim Fortsetzen eines Laufs, dessen Szenario nicht im geladenen Katalog steht, die Wahl „Sprechen“.
    // 06.12.2026: Rollenspiele mit langer Rolle sprechen über die Kette; dafür zählen die Sprachdienste.
    const liveAvailable = scenarioFull?.rolleLang ? azureTtsConfigured() : coachLiveEnabledFor(doc.scenarioId);
    const avatarProbe = avatarWege(isCostCapAdmin(auth.email));
    // Wie in `start`: Steht der freie Probelauf dieses Szenarios noch offen, nennt der Dialog vor der Auswertung keinen Credit.
    const freeEval = await hasOpenFreeTestEval(auth.uid, auth.oid, doc.scenarioId).catch(() => false);
    return NextResponse.json({
      ok: true,
      scenario: scenarioFull ? { ...publicScenario(scenarioFull), liveAvailable } : null,
      simulation: {
        id: doc.id,
        scenarioId: doc.scenarioId,
        // Paket 3 (12.11.2026): auch `finishing` (Auswertung rechnet). Den laufenden Stand fragt die Seite über
        // GET /api/simulation/status ab; `finishError` ist der letzte Fehlschlag (Lauf wieder `active`).
        status: doc.status,
        finishError: doc.finishError ?? null,
        // W2-1: Client-Uhr rechnet ab createdAt (Server bleibt die Wahrheit).
        createdAt: doc.createdAt,
        // Paket 4, C13 (12.11.2026): Pausenfelder der Uhr. Browser und Server rechnen beide mit `gespraechsZeitMs`.
        pausedMs: doc.pausedMs ?? 0,
        pauseSince: doc.pauseSince ?? null,
        liveAvailable,
        // Avatar-Probe (05.12.2026): bewegtes Gesicht im Sprachgespräch, nur für Betreiber-Konten (Schalter COACH_AVATAR).
        // `avatarSimli`: Der zweite Weg (Simli) steht nur im Menü, wenn sein Schlüssel in der Umgebung liegt.
        ...(avatarProbe.length ? { avatarAvailable: true, ...(avatarProbe.includes("simli") ? { avatarSimli: true } : {}) } : {}),
        freeEval,
        turns: doc.turns,
        feedback: doc.feedbackJson ?? null,
        competencyRatings: doc.competencyRatings ?? null,
        competencyError: doc.competencyError ?? null,
        debrief,
        delta: doc.deltaJson ?? null,
        attempt: doc.attempt ?? 1,
        focus: doc.focus ?? null,
        // Check-in in zwei Antworten (S8); `selfAssessment` ist daraus zusammengesetzt, bei Alt-Läufen der Freitext.
        checkin: doc.checkin ?? null,
        selfAssessment: doc.selfAssessment ?? null,
        mode: doc.mode ?? "practice",
        hardness: doc.hardness ?? "standard",
        coachNotes: doc.coachNotes ?? [],
        convoLocale: doc.convoLocale ?? null,
        timeUp: doc.closedByTime === true,
        // Welle 2: die Rolle hat das Gespräch beendet (Grund, Art).
        ende: doc.closedByPersona ?? null,
        // O2 Micro-Transfer: Vorsatz (Modell oder Lernende:r) + Rückmeldung.
        commitment: doc.commitment ?? null,
        transferCheck: doc.transferCheck ?? null,
        // 05.12.2026: „Diese Stelle noch einmal üben“. `verfuegbar` sagt, ob dieses Konto die Funktion sieht
        // (Schalter COACH_NOCHMAL); die Stelle selbst sucht die Seite mit derselben Funktion wie der Server.
        nochmal: { verfuegbar: nochmalErlaubt(isCostCapAdmin(auth.email)), versuche: doc.nochmal?.versuche ?? [], turn: doc.nochmal?.turn ?? null },
      },
    });
  } catch (err) {
    logger.apiError("/api/simulation/get", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
