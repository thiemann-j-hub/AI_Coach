import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getApiMessages } from "@/lib/server/get-request-locale";
import { simulationEnabled } from "@/lib/simulation/flags";
import { deleteSimulation } from "@/lib/server/simulation-store";
import { LOESCHEN_UNVOLLSTAENDIG, MesspunktLoeschFehler } from "@/lib/server/messpunkt-luecke";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  simId: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/),
});

/**
 * POST: eine Simulation endgültig löschen (Owner-Vorgabe 04.08.: Mülleimer
 * in der Liste, inkl. Datenbank). Nur eigene Docs (Ownership-Check im Store);
 * der Client bestätigt zweistufig, hier gibt es keine Wiederherstellung.
 */
export async function POST(req: NextRequest) {
  if (!simulationEnabled()) {
    return NextResponse.json(
      { ok: false, code: "SIMULATION_DISABLED" },
      { status: 503 }
    );
  }
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const rl = checkRateLimit(`sim-delete:${auth.uid}`, 20, 60_000, getApiMessages(req).rateLimited);
  if (rl) return rl;

  try {
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const deleted = await deleteSimulation(auth.uid, parsed.data.simId, { oid: auth.oid });
    if (!deleted) {
      return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    }
    logger.api("/api/simulation/delete", "deleted", {
      uid: auth.uid,
      simId: parsed.data.simId,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    // 30.11.2026: Der Messpunkt ließ sich nicht löschen, das Rollenspiel steht noch. Die Person versucht es noch einmal.
    if (err instanceof MesspunktLoeschFehler) {
      logger.api("/api/simulation/delete", "messpunkt-nicht-geloescht", { uid: auth.uid, simId: err.runId });
      return NextResponse.json(
        { ok: false, error: getApiMessages(req).deleteIncomplete, code: LOESCHEN_UNVOLLSTAENDIG.code },
        { status: LOESCHEN_UNVOLLSTAENDIG.status }
      );
    }
    logger.apiError("/api/simulation/delete", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
