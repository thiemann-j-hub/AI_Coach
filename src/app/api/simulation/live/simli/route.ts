import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { kiSchalterBlockt } from "@/lib/server/credits/entitlement";
import { isCostCapAdmin } from "@/lib/server/cost-cap";
import { azureTtsConfigured } from "@/lib/server/azure-tts";
import { liveVoiceFor } from "@/lib/server/live/live-voice";
import { simliSitzung } from "@/lib/server/live/simli";
import { sprachaufnahmeEinwilligungFehlt } from "@/lib/server/live/sprachaufnahme-gate";
import { getScenarioForUser } from "@/lib/server/scenario-store";
import { getSimulation } from "@/lib/server/simulation-store";
import { avatarWege, simliGesichtFuer } from "@/lib/simulation/avatar";
import { coachLiveEnabledFor, simulationEnabled } from "@/lib/simulation/flags";
import { logger } from "@/lib/logger";

/**
 * POST /api/simulation/live/simli — Avatar-Probe, zweiter Weg (Owner am 05.12.2026).
 *
 * Stellt für ein laufendes Sprachgespräch die Sitzungskarte von Simli aus. Zugang wie bei der Live-Karte, dazu:
 * nur Betreiber-Konten (Schalter COACH_AVATAR) und nur, wenn der Schlüssel SIMLI_API_KEY in der Umgebung liegt.
 * Das Gesicht wählt der Server: ein eigenes Gesicht des Szenarios, sonst das Mustergesicht, das dem Porträt der
 * Rolle am nächsten kommt, sonst eins nach der Stimme.
 * Antworten, bei denen der Browser still ohne Gesicht weitermacht: 404 NOT_AVAILABLE, 404 NO_FACE, 502 AVATAR_DOWN.
 *
 * 08.12.2026 (Blueprint Nachtrag 6, Station A): gilt auch für den Sprechweg „Kette“ (Rollenspiele mit langer Rolle).
 * Dort zählt statt des Live-Schalters, ob die Sprachdienste der Kette eingerichtet sind.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  simId: z.string().min(8).max(64).regex(/^[A-Za-z0-9-]+$/),
});

export async function POST(req: NextRequest) {
  if (!simulationEnabled()) {
    return NextResponse.json({ ok: false, code: "SIMULATION_DISABLED" }, { status: 503 });
  }
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const limited = checkRateLimit(`live-simli:${auth.uid}`, 20, 10 * 60 * 1000, "Zu viele Anfragen. Bitte kurz warten.");
  if (limited) return limited;
  const ki = await kiSchalterBlockt("/api/simulation/live/simli");
  if (ki) return ki;

  // Wer die Probe nicht sehen darf, erfährt nicht, dass es sie gibt.
  if (!avatarWege(isCostCapAdmin(auth.email)).includes("simli")) {
    return NextResponse.json({ ok: false, code: "NOT_AVAILABLE" }, { status: 404 });
  }

  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }
  const { simId } = parsed.data;

  const doc = await getSimulation(auth.uid, simId);
  if (!doc) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  if (doc.status !== "active") return NextResponse.json({ ok: false, code: "ALREADY_FINISHED" }, { status: 409 });
  const scenario = await getScenarioForUser(auth.uid, doc.scenarioId, auth.oid);
  if (!scenario) return NextResponse.json({ ok: false, code: "UNKNOWN_SCENARIO" }, { status: 410 });
  // Wie `liveAvailable` am Lauf: Die lange Rolle spricht über die Kette, alle anderen über das Live-Modell.
  const sprechenDa = scenario.rolleLang ? azureTtsConfigured() : coachLiveEnabledFor(doc.scenarioId);
  if (!sprechenDa) return NextResponse.json({ ok: false, code: "LIVE_OFF" }, { status: 404 });
  if (await sprachaufnahmeEinwilligungFehlt(auth.oid)) {
    return NextResponse.json({ ok: false, code: "EINWILLIGUNG" }, { status: 403 });
  }

  const stimme = liveVoiceFor(scenario.persona.voice, scenario.id, scenario.persona.liveVoice);
  // Varianten teilen das Porträt ihres Grundszenarios, also auch dessen Gesicht; ebenso Rollen mit geliehenem Porträt.
  const gesicht = simliGesichtFuer({ szenarioId: scenario.id, portraet: scenario.portraitVon ?? scenario.variante?.von ?? scenario.id, stimme });
  if (!gesicht) return NextResponse.json({ ok: false, code: "NO_FACE" }, { status: 404 });

  const sitzung = await simliSitzung(gesicht.faceId);
  if (!sitzung.ok) {
    logger.warn("simulation/live/simli", { uid: auth.uid, simId, status: sitzung.status, grund: sitzung.grund, gesicht: gesicht.name });
    return NextResponse.json({ ok: false, code: "AVATAR_DOWN" }, { status: 502 });
  }
  logger.api("/api/simulation/live/simli", "ok", { uid: auth.uid, simId, scenarioId: doc.scenarioId, gesicht: gesicht.name });
  return NextResponse.json({ ok: true, sessionToken: sitzung.sessionToken, gesicht: gesicht.name }, { headers: { "Cache-Control": "private, no-store" } });
}
