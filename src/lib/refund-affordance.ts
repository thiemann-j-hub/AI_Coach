/**
 * Refund-Affordanz beim Löschen eines Runs — geteilte SSOT für Server und Client.
 *
 * Der ECHTE Refund passiert ausschließlich serverseitig in /api/runs/delete
 * (zentraler CreditService, gebunden an run.centralSpendTxId). Dieses Modul
 * bündelt die beiden Zutaten, damit UI-Versprechen und Server-Verhalten nie
 * auseinanderlaufen:
 *
 * - refundEligibleOnDelete: der Run ist grundsätzlich erstattbar (zentraler
 *   Pfad aktiv UND spend-Transaktion gespeichert) → Feld `refundOnDelete`
 *   in /api/runs/get.
 * - refundWindowFrom: das Kulanzfenster ab createdAt — DIESELBE Rechnung
 *   entscheidet in /api/runs/delete über den Refund und im Delete-Button
 *   über die Anzeige.
 *
 * - Monatsgrenze (Owner-Entscheid 30.11.2026): höchstens REFUNDS_PER_MONTH Rückgaben je Person und Kalendermonat.
 *   refundDecision bündelt alle drei Zutaten (erstattbar, im Fenster, Grenze) zu EINER Antwort für Server und Knopf.
 *
 * Bewusst ohne Server-Imports (kein "server-only"), damit der Client-Button
 * dieselben Konstanten/Regeln nutzen kann.
 */

/** Kulanz-Fenster: Credit-Rückgabe bei Löschung innerhalb von 10 Minuten. */
export const REFUND_WINDOW_MS = 10 * 60 * 1000;

/**
 * Grundsätzliche Erstattbarkeit eines Runs (zeitunabhängig): exakt die
 * Bedingung, unter der /api/runs/delete im Fenster real zentral erstattet —
 * CREDITS_CENTRAL an UND der Run trägt die spend-Transaktion als Anker.
 * Alt-Runs ohne txId (lokaler/gratis Pfad) sind nie zentral erstattbar.
 */
export function refundEligibleOnDelete(
  creditsCentral: boolean,
  centralSpendTxId: string | null | undefined
): boolean {
  return creditsCentral && !!centralSpendTxId;
}

/**
 * Fensterrechnung ab createdAt (ISO-String). Ungültiges/fehlendes createdAt
 * ⇒ nie im Fenster (fail-closed: lieber keine Erstattung versprechen).
 * createdAt ist der Zeitpunkt der ERSTEN Speicherung des Laufs: /api/runs/save lässt ihn seit B2 (Go-Live-Prüfung
 * 12.11.2026) stehen. Vorher setzte jedes erneute Speichern ihn auf „jetzt“ und öffnete das Fenster neu.
 * windowEndsAtMs dient der Anzeige „Erstattung bis HH:MM“.
 */
export function refundWindowFrom(
  createdAt: string | null | undefined,
  nowMs: number
): { withinWindow: boolean; windowEndsAtMs: number | null } {
  const createdMs = createdAt ? new Date(createdAt).getTime() : NaN;
  const ageMs = nowMs - createdMs;
  return {
    withinWindow: Number.isFinite(ageMs) && ageMs <= REFUND_WINDOW_MS,
    windowEndsAtMs: Number.isFinite(createdMs) ? createdMs + REFUND_WINDOW_MS : null,
  };
}

/**
 * Monatsgrenze (Owner-Entscheid 30.11.2026): höchstens so viele Credit-Rückgaben durch Löschen je Person und
 * Kalendermonat. Vorher ging „analysieren, binnen 10 Minuten löschen, Credit zurück“ beliebig oft.
 * Löschen selbst bleibt immer möglich; ist die Grenze erreicht, bleibt der Credit verbraucht.
 */
export const REFUNDS_PER_MONTH = 3;

/** Kalendermonat in deutscher Ortszeit (Europe/Berlin), z. B. „2026-11“: Die Grenze beginnt am Monatsersten um 0 Uhr neu. */
export function refundMonthKey(nowMs: number): string {
  const teile = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).formatToParts(
    new Date(nowMs)
  );
  const teil = (typ: string) => teile.find((t) => t.type === typ)?.value ?? "";
  return `${teil("year")}-${teil("month")}`;
}

/** Ist die Monatsgrenze erreicht? `usedThisMonth` = schon gezählte Rückgaben der Person im laufenden Monat. */
export function refundLimitReached(usedThisMonth: number): boolean {
  return Number.isFinite(usedThisMonth) && usedThisMonth >= REFUNDS_PER_MONTH;
}

/**
 * Die EINE Antwort für Server und Knopf:
 *  - "refund": erstattbar, im Fenster, Grenze nicht erreicht → Löschen gibt den Credit zurück.
 *  - "limit":  erstattbar und im Fenster, aber die Monatsgrenze ist erreicht → Löschen ohne Rückgabe, mit Hinweis.
 *  - "none":   nicht erstattbar oder Fenster abgelaufen → Löschen ohne Rückgabe.
 */
export type RefundDecision = "refund" | "limit" | "none";

export function refundDecision(a: {
  /** refundEligibleOnDelete: Bezahlsystem an und Buchungsnummer am Lauf. */
  eligible: boolean;
  createdAt: string | null | undefined;
  nowMs: number;
  limitReached: boolean;
}): RefundDecision {
  if (!a.eligible || !refundWindowFrom(a.createdAt, a.nowMs).withinWindow) return "none";
  return a.limitReached ? "limit" : "refund";
}
