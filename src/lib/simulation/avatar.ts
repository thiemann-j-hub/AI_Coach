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

/**
 * Zweiter Weg (Owner am 05.12.2026: „lass uns Simli als Alternative ausprobieren“): Simli macht aus dem Ton der
 * Rolle ein lippensynchrones Video. Der Sprachweg bleibt, wie er ist; der Browser reicht den Ton der Rolle an Simli
 * weiter und zeigt dessen Video. Vorteil gegenüber dem ersten Weg: eigene Gesichter aus einem Porträt und rund
 * 1 Cent je Minute. Offen (Anfrage vom 05.12.2026): Verarbeitung nur in der EU.
 * Der Weg ist nur da, wenn der Schlüssel `SIMLI_API_KEY` in der Umgebung liegt, und nur für Betreiber-Konten.
 */
export type AvatarWeg = "google" | "simli";

export function simliKonfiguriert(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean((env.SIMLI_API_KEY ?? "").trim());
}

/** PURE (getestet): Welche Wege darf dieses Konto im Menü sehen? Leer = keine Probe. */
export function avatarWege(istBetreiber: boolean, env: Record<string, string | undefined> = process.env): AvatarWeg[] {
  if (!avatarErlaubt(istBetreiber, env)) return [];
  return simliKonfiguriert(env) ? ["google", "simli"] : ["google"];
}

/**
 * Mustergesichter von Simli, im kostenlosen Tarif nutzbar. Die Kennungen stehen in der Anleitung von Simli und im
 * Konto (beides am 05.12.2026 abgeglichen). Aufgenommen sind nur die Gesichter, die einem unserer Porträts ähneln.
 */
export const SIMLI_MUSTER = {
  Anna: "14c60d62-6ebf-424d-b626-1f4f91c33b04",
  Sophie: "99126e69-c224-404c-9aed-80805c1c9a94",
  Kate: "c060fe44-9b14-43e8-b92c-83a0e230db11",
  Tina: "66d1f5af-9b9b-49e2-a97f-6f5f3d59a2d5",
  Mei: "084479bf-de7c-4df0-8d9c-5484193ecd27",
  Elena: "80459b57-2d66-4ca7-8682-59e1c649bc53",
  Lukas: "a36d66df-a23d-4569-996b-d0e990019857",
  Mateo: "99767950-9d68-4783-a305-9118006d3363",
  Hank: "9fcd5739-bf66-49a5-b525-d02d7f0bc2fc",
} as const;
export type SimliMuster = keyof typeof SIMLI_MUSTER;

/**
 * Owner am 05.12.2026: Die Gesichter sollen zu unseren Personenbildern passen. Solange es keine eigenen Gesichter
 * gibt (bezahlter Tarif), bekommt jede Rolle das Mustergesicht, das ihrem Porträt in `public/personas` am nächsten
 * kommt: Gesamteindruck, Haare, Alter, Brille, Kleidung, am 05.12.2026 Bild für Bild verglichen. Schlüssel ist die
 * Kennung des Porträts (bei Varianten die des Grundszenarios).
 * Grenze: Für Männer gibt es unter den Mustern nur drei Gesichter, die unseren Porträts ähneln. Deshalb teilen sich
 * mehrere Rollen ein Gesicht (im Betrieb gesehen am 05.12.2026: Das zuerst gewählte Muster für Viktor Lang passte
 * nicht zum Porträt). Wirklich passend wird es erst mit eigenen Gesichtern aus unseren Porträts (`SIMLI_FACES`).
 */
export const SIMLI_MUSTER_JE_PORTRAET: Readonly<Record<string, SimliMuster>> = {
  "sim-appraisal-stone": "Lukas",
  "sim-azubi-roth": "Lukas",
  "sim-coaching-morgan": "Anna",
  "sim-cold-kessler": "Tina",
  "sim-complaint-hartmann": "Anna",
  "sim-critique-vance": "Hank",
  "sim-discovery-weber": "Lukas",
  "sim-disengaged-keller": "Lukas",
  "sim-feedback-jansen": "Anna",
  "sim-feedback-kroll": "Mateo",
  "sim-handover-sommer": "Kate",
  "sim-media-vogt": "Elena",
  "sim-merge-brandt": "Hank",
  "sim-peer-falk": "Hank",
  "sim-peer-lang": "Hank",
  "sim-peer-niemann": "Hank",
  "sim-performance-reed": "Lukas",
  "sim-price-faber": "Hank",
  "sim-price-marten": "Sophie",
  "sim-promotion-albrecht": "Mei",
  "sim-upward-rieger": "Hank",
  "ws-hr-pitch-mittelstand": "Sophie",
};

const SIMLI_KENNUNG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PURE (getestet): eigene Gesichter aus `SIMLI_FACES`, einem JSON-Objekt „Szenario-Kennung → Gesicht bei Simli“;
 * der Schlüssel `*` gilt für alle Szenarien ohne eigenen Eintrag. Unlesbares und Einträge, die keine Kennung sind,
 * zählen nicht.
 */
export function simliEigeneGesichter(env: Record<string, string | undefined> = process.env): Record<string, string> {
  const roh = (env.SIMLI_FACES ?? "").trim();
  if (!roh) return {};
  try {
    const o = JSON.parse(roh) as unknown;
    if (!o || typeof o !== "object" || Array.isArray(o)) return {};
    return Object.fromEntries(
      Object.entries(o as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string" && SIMLI_KENNUNG.test(e[1]))
    );
  } catch {
    return {};
  }
}

/**
 * PURE (getestet): Gesicht bei Simli für dieses Gespräch, in dieser Reihenfolge:
 *   1. das eigene Gesicht des Szenarios oder seines Porträts (`SIMLI_FACES`), dann das eigene für alle (`*`),
 *   2. das Mustergesicht, das dem Porträt der Rolle am nächsten kommt,
 *   3. für Rollen ohne Porträt (eigene Szenarien) ein Mustergesicht nach der Stimme.
 * Eine unbekannte Stimme ohne Porträt und ohne eigenes Gesicht bekommt keins (null): Dann läuft es nur mit Ton.
 */
export function simliGesichtFuer(
  p: { szenarioId: string; portraet?: string | null; stimme: string | null | undefined },
  env: Record<string, string | undefined> = process.env
): { faceId: string; name: string } | null {
  const portraet = p.portraet || p.szenarioId;
  const eigene = simliEigeneGesichter(env);
  const eigen = eigene[p.szenarioId] ?? eigene[portraet] ?? eigene["*"];
  if (eigen) return { faceId: eigen, name: "eigen" };
  const nachBild = SIMLI_MUSTER_JE_PORTRAET[portraet];
  if (nachBild) return { faceId: SIMLI_MUSTER[nachBild], name: nachBild };
  const v = LIVE_VOICES.find((x) => x.id === p.stimme);
  if (!v) return null;
  const reif = v.character === "mature" || v.character === "firm" || v.character === "informative";
  const name: SimliMuster = v.gender === "w" ? (reif ? "Sophie" : "Anna") : reif ? "Hank" : "Lukas";
  return { faceId: SIMLI_MUSTER[name], name };
}
