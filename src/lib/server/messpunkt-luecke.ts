/**
 * Zusage (Betriebsvereinbarung § 6.4, Datenschutz): Löscht eine Person eine Übung oder Analyse, wird der
 * Radar-Messpunkt mit den Belegzitaten MIT gelöscht.
 *
 * Bis 30.11.2026 war das Löschen des Messpunkts fehlertolerant: Scheiterte es (außer „nicht gefunden“), wurde das nur
 * protokolliert, die Übung trotzdem gelöscht, und nichts holte es nach. Der Messpunkt mit wörtlichen Zitaten blieb dann
 * ohne den Lauf liegen, der auf ihn zeigt.
 *
 * Jetzt gilt: erst der Messpunkt, dann der Lauf. Lässt sich der Messpunkt nicht löschen, bleibt der Lauf stehen und die
 * Person bekommt einen Fehler, damit sie es noch einmal versucht. `deleteCoachMeasurement` meldet dazu `failed`.
 *
 * Bewusst eine eigene Datei ohne Datenbank: Viele Prüfungen ersetzen `radar-emit` durch eine Attrappe, die nur
 * `deleteCoachMeasurement` kennt. Diese Helfer müssen dort trotzdem echt sein.
 */

/** Hat das Löschen eines Messpunkts eine Lücke gelassen? Verträgt auch Rückgaben ohne `failed` (ältere Attrappen). */
export function messpunktLuecke(ergebnis: unknown): boolean {
  const failed = (ergebnis as { failed?: unknown } | null | undefined)?.failed;
  return typeof failed === "number" && failed > 0;
}

/** Der Messpunkt eines Laufs ließ sich nicht löschen: Der Lauf bleibt stehen, die Route meldet DELETE_INCOMPLETE. */
export class MesspunktLoeschFehler extends Error {
  readonly code = "DELETE_INCOMPLETE";
  constructor(readonly runId: string) {
    super("Messpunkt nicht gelöscht – der Lauf bleibt stehen");
    this.name = "MesspunktLoeschFehler";
  }
}

/** Status und Code, mit denen die Lösch-Routen eine unvollständige Löschung melden. */
export const LOESCHEN_UNVOLLSTAENDIG = { status: 503, code: "DELETE_INCOMPLETE" } as const;
