import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getApiMessages } from "@/lib/server/get-request-locale";
import { deleteLearningHistory } from "@/lib/server/account-delete";
import { LOESCHEN_UNVOLLSTAENDIG } from "@/lib/server/messpunkt-luecke";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

/**
 * R8 — DELETE /api/account/history
 * Löscht die Lern-Historie des eingeloggten Nutzers HART (alle runs + Radar-
 * Messpunkte). Account/Credits/Rechnungen bleiben bestehen. Auth-gated (nur die
 * eigene uid), rate-limitiert.
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const rl = checkRateLimit(`account-history-del:${auth.uid}`, 5, 60_000, getApiMessages(req).rateLimited);
  if (rl) return rl;

  const { uid, oid } = auth;
  try {
    const result = await deleteLearningHistory(uid, oid);
    // 30.11.2026: Blieben Läufe stehen, weil sich ihr Messpunkt nicht löschen ließ, ist das kein Erfolg.
    // Die Profil-Seite zeigt dann „Löschen fehlgeschlagen, bitte später erneut“; ein neuer Versuch holt es nach.
    if (result.runsKept > 0) {
      return NextResponse.json(
        { ok: false, error: "delete_incomplete", code: LOESCHEN_UNVOLLSTAENDIG.code, ...result },
        { status: LOESCHEN_UNVOLLSTAENDIG.status }
      );
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    logger.apiError("/api/account/history", e);
    return NextResponse.json({ ok: false, error: "delete_failed", code: "INTERNAL_ERROR" }, { status: 500 });
  }
}
