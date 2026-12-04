// src/app/api/health/route.ts
import { NextResponse } from "next/server";
import { buildStamp } from "@/lib/server/build-stamp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Liveness-Probe: 200, solange der Prozess laeuft. Keine externen Dependencies
 * (bewusst), damit ein langsames Cosmos/Gemini die Liveness NICHT rot faerbt —
 * dafuer ist /api/ready zustaendig. Oeffentlich + ungeauthet (Plattform-Check).
 */
export async function GET() {
  // A3 Deploy-Provenienz: Stand aus dem Bau (build-stamp.ts), nicht mehr aus den App-Settings BUILD_*.
  const stamp = buildStamp();
  return NextResponse.json(
    {
      ok: true,
      status: "alive",
      sha: stamp.sha,
      branch: stamp.branch,
      stampedAt: stamp.builtAt,
      // 04.12.2026: Der Name des Textmodells steht hier nicht mehr (die Seite ist ohne Anmeldung lesbar). Er steht
      // jetzt in /api/quality/stats, hinter dem Dienst-Schlüssel.
    },
    { status: 200 }
  );
}
