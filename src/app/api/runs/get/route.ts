// src/app/api/runs/get/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { findPreviousMeasuredRun, getOwnRun, sessionAccess } from "@/lib/server/runs-store";
import { creditsCentralEnabled } from "@/lib/server/credits/credit-service";
import { refundEligibleOnDelete, refundLimitReached, refundWindowFrom } from "@/lib/refund-affordance";
import { rueckgabenImMonat } from "@/lib/server/credits/rueckgabe-zaehler";
import { computeMeasurementDelta } from "@/lib/measurement-delta";
import { getApiMessages } from "@/lib/server/get-request-locale";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sessionIdSchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9_-]+$/, "sessionId must be url-safe (a-zA-Z0-9_-).");

const runIdSchema = z.string().min(1).max(256);

export async function GET(req: NextRequest) {
  const apiMsg = getApiMessages(req);

  // Auth check
  const authResult = await requireAuth(req);
  if (authResult instanceof NextResponse) return authResult;
  const { uid } = authResult;

  // 30 Lesezugriffe je Minute. S4 (Go-Live-Prüfung 12.11.2026): je Person statt je Adresse.
  const rlResponse = checkRateLimit(`runs-get:${uid}`, 30, 60_000, apiMsg.rateLimited);
  if (rlResponse) return rlResponse;

  const sp = req.nextUrl.searchParams;
  const sessionId = sp.get("sessionId") ?? "";
  const runId = sp.get("runId") ?? sp.get("id") ?? "";

  const p1 = sessionIdSchema.safeParse(sessionId);
  if (!p1.success) {
    return NextResponse.json(
      { ok: false, error: p1.error.flatten(), code: "BAD_SESSION_ID" },
      { status: 400 }
    );
  }

  const p2 = runIdSchema.safeParse(runId);
  if (!p2.success) {
    return NextResponse.json(
      { ok: false, error: p2.error.flatten(), code: "BAD_RUN_ID" },
      { status: 400 }
    );
  }

  try {
    // B3 (Go-Live-Prüfung 12.11.2026): nur mit eigenem Sitzungsdokument, und nur der eigene Lauf.
    const access = await sessionAccess(sessionId, uid);
    if (access === "foreign") {
      return NextResponse.json(
        { ok: false, error: apiMsg.accessDenied, code: "FORBIDDEN" },
        { status: 403 }
      );
    }

    const data = access === "own" ? await getOwnRun(sessionId, runId, uid) : null;
    if (!data) {
      return NextResponse.json(
        { ok: false, error: apiMsg.notFound, code: "NOT_FOUND" },
        { status: 404 }
      );
    }

    // Delta-Card (P0-1): Vorgaenger = juengster eigener Run mit
    // beobachtbarem Messpunkt (Skalen-SSOT radar-contract, 1–4). Fail-soft:
    // ein Query-Fehler kostet nur die Card, nie den Report.
    let previousComparison: unknown = null;
    try {
      const currentRatings = data.analysisJson?.competency_ratings ?? [];
      if (data.createdAt) {
        const prev = await findPreviousMeasuredRun(uid, data.createdAt, runId);
        if (prev) {
          const delta = computeMeasurementDelta(currentRatings, prev.competencyRatings);
          // Nur mitschicken, wenn es ueberhaupt eine Aussage gibt.
          if (delta.comparableCount > 0 || delta.notComparableCount > 0) {
            previousComparison = {
              prev: {
                runId: prev.runId,
                createdAt: prev.createdAt,
                conversationType: prev.conversationType,
                conversationSubType: prev.conversationSubType,
              },
              current: delta.current,
              previous: delta.previous,
              deltas: delta.deltas,
              comparableCount: delta.comparableCount,
              notComparableCount: delta.notComparableCount,
            };
          }
        }
      }
    } catch (e) {
      logger.apiError("/api/runs/get/delta", e, { runId });
    }

    // Monatsgrenze der Rückgabe (Owner-Entscheid 30.11.2026): Der Zähler wird nur gelesen, wenn der Lauf sonst
    // erstattbar wäre (Bezahlsystem an, Buchungsnummer, noch im Fenster) — dieselbe Rechnung wie in /api/runs/delete.
    const jetzt = Date.now();
    const eligible = refundEligibleOnDelete(creditsCentralEnabled(), data.centralSpendTxId);
    const refundLimit =
      eligible && refundWindowFrom(data.createdAt, jetzt).withinWindow && refundLimitReached(await rueckgabenImMonat(uid, jetzt));

    return NextResponse.json(
      {
        ok: true,
        run: {
          id: data.id,
          createdAt: data.createdAt ?? null,
          conversationType: data.conversationType ?? null,
          conversationSubType: data.conversationSubType ?? null,
          goal: data.goal ?? null,
          lang: data.lang ?? null,
          jurisdiction: data.jurisdiction ?? null,
          transcriptText: data.transcriptText ?? null,
          analysisJson: data.analysisJson ?? null,
          ragContext: data.ragContext ?? null,
          scoreOverall: data.scoreOverall ?? data.analysisJson?.scores?.overall ?? null,
          summary: data.summary ?? data.analysisJson?.summary ?? null,
          rating: typeof data.rating === "number" ? data.rating : null,
        },
        // Entwicklung seit letzter Messung (null = erster Messlauf) — P0-1.
        previousComparison,
        // Steuert die Refund-Affordanz des Delete-Buttons: true, wenn der
        // zentrale Credit-Pfad aktiv ist UND dieser Run seine spend-Transaktion
        // traegt — exakt die Bedingung, unter der /api/runs/delete im
        // 10-Min-Fenster real erstattet. Das Fenster selbst rechnet der Client
        // live aus createdAt (geteilte SSOT refund-affordance); ein serverseitig
        // eingefrorenes Fenster-Flag wuerde zwischen Fetch und Klick veralten.
        refundOnDelete: eligible,
        // true: Die Person hat die Rückgaben dieses Monats schon verbraucht. Der Knopf verspricht dann keine
        // Rückgabe und zeigt den Hinweis; /api/runs/delete löscht ohne Rückgabe.
        refundLimitReached: refundLimit,
      },
      { status: 200 }
    );
  } catch (err: any) {
    logger.apiError("/api/runs/get", err);
    return NextResponse.json(
      { ok: false, error: apiMsg.internalError, code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
