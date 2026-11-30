import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getApiMessages } from "@/lib/server/get-request-locale";
import { deleteAccount } from "@/lib/server/account-delete";
import { LOESCHEN_UNVOLLSTAENDIG } from "@/lib/server/messpunkt-luecke";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

/**
 * R8 — DELETE /api/account
 * Vollständige Löschung der personenbezogenen Daten des eingeloggten Nutzers
 * (Lern-Historie + Sessions + Nutzungs-Zähler + Entra-Token-Store + Profil).
 * Rechnungen bleiben (gesetzliche Aufbewahrung). Der Client loggt danach aus.
 *
 * Irreversibel → verlangt Bestätigung im Body: { "confirm": "DELETE" }.
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  const rl = checkRateLimit(`account-del:${auth.uid}`, 3, 60_000, getApiMessages(req).rateLimited);
  if (rl) return rl;

  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* leerer Body → confirmation_required unten */
  }
  if (body?.confirm !== "DELETE") {
    return NextResponse.json(
      { ok: false, error: "confirmation_required", code: "CONFIRM_REQUIRED" },
      { status: 400 }
    );
  }

  const { uid, oid } = auth;
  try {
    const result = await deleteAccount(uid, oid, { beiLueckeAnhalten: true });
    // 30.11.2026: Unvollständig (ein Messpunkt ließ sich nicht löschen) ist kein Erfolg. Sitzungen und Profil stehen
    // dann noch, die Person bleibt angemeldet und versucht es noch einmal.
    if (result.runsKept > 0) {
      return NextResponse.json(
        { ok: false, error: "delete_incomplete", code: LOESCHEN_UNVOLLSTAENDIG.code, ...result },
        { status: LOESCHEN_UNVOLLSTAENDIG.status }
      );
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    logger.apiError("/api/account", e);
    return NextResponse.json({ ok: false, error: "delete_failed", code: "INTERNAL_ERROR" }, { status: 500 });
  }
}
