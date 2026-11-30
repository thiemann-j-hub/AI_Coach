"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, RotateCcw, Loader2 } from "lucide-react";
import { authFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "@/i18n/useTranslation";
import { localeBcp47, type Locale } from "@/i18n/config";
import { REFUNDS_PER_MONTH, refundDecision, refundWindowFrom } from "@/lib/refund-affordance";

/**
 * Löscht einen Run und macht das 10-Min-Erstattungsfenster im UI eindeutig
 * sichtbar (Zustand aus createdAt, SSOT refund-affordance). Die Server-Wahrheit
 * (/api/runs/delete) bleibt die Autorität — der Toast nach dem Klick spiegelt,
 * was wirklich passiert ist (erstattet ja/nein).
 */
export function DeleteRunButton({
  sessionId,
  runId,
  createdAt,
  refundOnDelete = false,
  refundLimitReached = false,
}: {
  sessionId: string;
  runId: string;
  createdAt: string | null;
  /** Server-Wahrheit aus /api/runs/get: Run ist im zentralen Credit-Pfad
   *  grundsätzlich erstattbar (CREDITS_CENTRAL an + spend-Transaktion gespeichert). */
  refundOnDelete?: boolean;
  /** Server-Wahrheit aus /api/runs/get: Die Rückgaben dieses Monats sind verbraucht (Monatsgrenze, 30.11.2026). */
  refundLimitReached?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  // Go-Live-Prüfung (12.11.2026): Texte aus dem Wörterbuch, Uhrzeit in der Sprache der Oberfläche.
  const { t, locale } = useTranslation();
  const bcp47 = localeBcp47[locale as Locale] ?? "en-US";
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  // Refund-Affordanz NUR zeigen, wenn der Run zentral erstattbar ist UND im
  // 10-Min-Fenster liegt — sonst verspräche der Button eine Erstattung, die
  // der Server nie ausführt.
  // Monatsgrenze: Im Fenster, aber die Rückgaben des Monats sind verbraucht → kein Versprechen, dafür der Hinweis.
  // Dieselbe Rechnung (refundDecision) entscheidet in /api/runs/delete.
  const jetzt = Date.now();
  const { windowEndsAtMs } = refundWindowFrom(createdAt, jetzt);
  const entscheid = refundDecision({ eligible: refundOnDelete, createdAt, nowMs: jetzt, limitReached: refundLimitReached });
  const refundable = entscheid === "refund";
  const limitNote = entscheid === "limit" ? t.report.refundLimitNote.replace("{max}", String(REFUNDS_PER_MONTH)) : null;
  const refundUntil =
    refundable && windowEndsAtMs !== null
      ? new Date(windowEndsAtMs).toLocaleTimeString(bcp47, {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  async function doDelete() {
    setBusy(true);
    try {
      const res = await authFetch("/api/runs/delete", {
        method: "POST",
        body: JSON.stringify({ sessionId, runId }),
      });
      const j = await res.json().catch(() => ({} as any));
      if (!res.ok || !j?.ok) {
        throw new Error(j?.error ? String(j.error) : `HTTP ${res.status}`);
      }
      // Toast spiegelt die Server-Wahrheit. "Fenster abgelaufen" NUR zeigen,
      // wenn der Run erstattbar war (sonst gab es nie eine Refund-Erwartung).
      const description = j?.refunded
        ? t.report.deleteRefunded
        : j?.refundLimitReached
          ? t.report.deleteLimitReached.replace("{max}", String(REFUNDS_PER_MONTH))
          : refundOnDelete
            ? t.report.deleteNotRefunded
            : undefined;
      toast({
        title: t.report.deleted,
        ...(description ? { description } : {}),
      });
      router.push("/runs-dashboard");
    } catch (e: any) {
      toast({
        variant: "destructive",
        title: t.common.deleteFailed,
        description: e?.message ?? "",
      });
      setBusy(false);
      setConfirming(false);
    }
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">{t.simulation.builderDeleteConfirm}</span>
        <button
          onClick={doDelete}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-destructive/90 px-3 py-1.5 font-medium text-destructive-foreground hover:bg-destructive disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          {t.report.deleteYes}
        </button>
        <button
          onClick={() => setConfirming(false)}
          disabled={busy}
          className="rounded-lg px-3 py-1.5 text-muted-foreground hover:text-foreground"
        >
          {t.common.cancel}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-0.5">
      <button
        onClick={() => setConfirming(true)}
        // An der Monatsgrenze steht der Satz sichtbar unter dem Knopf: kein zweites Mal als Tooltip.
        title={refundable ? t.report.refundOpen : limitNote ? undefined : t.report.refundClosed}
        className={
          refundable
            ? "pn-none inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-primary/20"
            : "pn-none inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-destructive hover:border-destructive/30"
        }
      >
        {refundable ? <RotateCcw className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
        {refundable ? t.report.deleteAndRefund : t.simulation.builderDeleteCta}
      </button>
      {refundUntil && (
        <span className="text-[11px] text-muted-foreground">
          {t.report.refundUntil.replace("{time}", refundUntil)}
        </span>
      )}
      {limitNote && (
        <span className="max-w-xs text-right text-[11px] text-muted-foreground">{limitNote}</span>
      )}
    </div>
  );
}
