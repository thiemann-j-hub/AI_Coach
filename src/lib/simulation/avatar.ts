/**
 * Avatar-Probe (Nordskills-Auswertung, Schritt 5, Owner-Ja am 05.12.2026): Die Rolle bekommt im Sprachweg ein
 * bewegtes Gesicht. Erster Weg ist der Live Avatar von Google, weil er über denselben EU-Zugang läuft wie das
 * Sprachmodell (kein neuer Dienstleister): Das Live-Modell liefert statt Ton ein Video mit Ton (MP4, 704 x 1280,
 * 24 Bilder je Sekunde), auch während die Rolle zuhört.
 *
 * Gemessen am 05.12.2026 (roher Anschluss, Mehrfachregion „eu“):
 *  - fertige Gesichter gehen ohne Freischaltung; eigene Gesichter (`customized_avatar`) nur über Googles Vertrieb,
 *  - gesprochener Eingang, Mitschrift beider Seiten, Unterbrechen und Werkzeuge funktionieren wie im Tonweg,
 *  - rund 1 MB Video je Sekunde, auch im Zuhören; berechnet wird nur die Sprechzeit
 *    (6.192 Tokens je Sekunde zu 1 Dollar je Million, also rund 37 Cent je Sprechminute, dazu der Ton).
 *
 * Dieses Modul ist rein: Schalter, Gesichter, Zuordnung. Die Probe ist nur für Betreiber-Konten.
 */
import { LIVE_VOICES } from "./live-voices";

/** Fertige, fotorealistische Gesichter von Google (per Verbindungsaufbau geprüft am 05.12.2026). */
export const AVATAR_GESICHTER = ["Paul", "Sam", "Jay", "Kira", "Vera"] as const;
export type AvatarGesicht = (typeof AVATAR_GESICHTER)[number];

/**
 * Schalter COACH_AVATAR: `admin` (Standard: nur Betreiber-Konten aus ADMIN_EMAILS, und nur, wenn sie es im Menü des
 * Gesprächs selbst einschalten) | `off` (Rückweg: kein Menüpunkt, kein Video). Eine Stufe „für alle“ gibt es bewusst
 * nicht, auch nicht über einen anderen Wert: Davor stehen Preis, Datenschutzseite und das Urteil des Owners.
 */
export function coachAvatarScope(env: Record<string, string | undefined> = process.env): "off" | "admin" {
  return (env.COACH_AVATAR ?? "admin").trim().toLowerCase() === "off" ? "off" : "admin";
}

/** PURE: Darf dieses Konto die Avatar-Probe sehen? `istBetreiber` kommt vom Server (ADMIN_EMAILS). */
export function avatarErlaubt(istBetreiber: boolean, env: Record<string, string | undefined> = process.env): boolean {
  return coachAvatarScope(env) === "admin" && istBetreiber;
}

/**
 * PURE (getestet): Gesicht zur Stimme der Rolle. Es gibt nur fünf fertige Gesichter, deshalb entscheiden Geschlecht
 * und Charakter der Stimme: reife und bestimmte Stimmen bekommen das ältere Gesicht. Eine unbekannte Stimme bekommt
 * kein Gesicht (null), dann läuft das Gespräch wie immer nur mit Ton.
 */
export function avatarFuerStimme(stimme: string | null | undefined): AvatarGesicht | null {
  const v = LIVE_VOICES.find((x) => x.id === stimme);
  if (!v) return null;
  const reif = v.character === "mature" || v.character === "firm" || v.character === "informative";
  if (v.gender === "w") return reif ? "Vera" : "Kira";
  return reif ? "Paul" : "Sam";
}

/** PURE: Nur bekannte Namen gehen an Google (die Karte trägt den Namen, der Browser kann ihn nicht wählen). */
export function istAvatarGesicht(name: unknown): name is AvatarGesicht {
  return typeof name === "string" && (AVATAR_GESICHTER as readonly string[]).includes(name);
}
