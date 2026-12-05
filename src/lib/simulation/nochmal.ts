/**
 * „Diese Stelle noch einmal üben“ (Nordskills-Auswertung, Schritt 3, 05.12.2026).
 *
 * Die Auswertung zeigt im „Größten Hebel“ den einen Moment mit Zitat und wirksamerem Weg. Hier bekommt die Person
 * einen zweiten Versuch an genau dieser Stelle: Die Rolle hat gesagt, was sie gesagt hat; die Person antwortet neu;
 * ein kurzer Vergleich sagt, was jetzt besser ist. Erster und neuer Versuch stehen nebeneinander. Grundlage ist das
 * gespeicherte Gespräch, nicht das Gedächtnis eines Coaches. Bis zu drei neue Versuche, ohne Credit; die Punktzahl
 * der Auswertung ändert sich nicht.
 *
 * Dieses Modul ist rein (keine Server-Abhängigkeiten): die Stelle finden, Grenzen, Schalter.
 */
import { findeZitatStelle, zitateImText, type ZugLike } from "./zitat-stelle";

/** So viele NEUE Versuche gibt es je Auswertung. */
export const NOCHMAL_MAX_VERSUCHE = 3;
/** Länge eines neuen Versuchs; ein Gesprächsbeitrag, kein Aufsatz. */
export const NOCHMAL_MAX_ZEICHEN = 600;
/** Für Anzeige und Vergleich wird ein langer Beitrag aus dem Gespräch gekürzt (Sprachweg: bis zu einer Minute Rede). */
export const NOCHMAL_ZUG_ZEICHEN = 900;

export interface NochmalVersuch {
  /** Der neue Beitrag der Person, wie sie ihn geschrieben hat. */
  text: string;
  /** Ein Satz: was jetzt besser ist als im ersten Versuch (oder ehrlich: was nicht). */
  besser: string;
  /** Ein Satz: was noch offen bleibt; leer, wenn nichts. */
  offen: string;
  /** Der Vergleich hält den neuen Versuch für wirksamer als den ersten. */
  wirksamer: boolean;
  at: string;
}

/** Am Lauf gespeichert: die Stelle (Zug im Gespräch) und die neuen Versuche. */
export interface NochmalStand {
  turn: number;
  versuche: NochmalVersuch[];
}

export interface HebelStelle {
  /** Index des Beitrags der Person im Gespräch. */
  turn: number;
  /** Was die Person an dieser Stelle gesagt hat (erster Versuch). */
  erster: string;
  /** Was die Rolle direkt davor gesagt hat; null, wenn davor nichts von ihr steht. */
  vorher: string | null;
}

const kurz = (text: string) => {
  const t = String(text ?? "").trim();
  return t.length > NOCHMAL_ZUG_ZEICHEN ? t.slice(0, NOCHMAL_ZUG_ZEICHEN).trimEnd() + " …" : t;
};

/**
 * PURE (getestet). Findet die Stelle des „Größten Hebels“:
 *  1. das erste wörtliche Zitat im Hebel-Text, das in einem Beitrag der PERSON steht;
 *  2. sonst das erste Zitat der ROLLE: Dann ist die Stelle der Beitrag der Person direkt danach („Als Alex sagte …,
 *     bist Du zu schnell in die Lösung gegangen“ zitiert nur die Rolle, gemeint ist die Antwort darauf).
 * Ein Beispielsatz des Coaches steht in keinem Beitrag und zählt deshalb nie. Ohne Treffer gibt es keinen zweiten
 * Versuch (null), dann zeigt die Seite den Knopf nicht.
 * Gemessen am 05.12.2026 an den 28 fertigen Auswertungen im Betrieb: 18 mit Stelle; von den 14 seit dem neuen
 * Richter (30.10.2026) hatten 13 eine, von den 14 älteren nur 5 (dort zitierte der Hebel oft gar nicht).
 */
export function findeHebelStelle(
  nextStep: string | null | undefined,
  turns: ReadonlyArray<ZugLike> | null | undefined,
  personaName?: string | null
): HebelStelle | null {
  if (!turns?.length || typeof nextStep !== "string" || !nextStep.trim()) return null;
  const zitate = zitateImText(nextStep);
  const stelleBei = (turn: number): HebelStelle => {
    let vorher: string | null = null;
    for (let i = turn - 1; i >= 0; i--) {
      if (turns[i].role === "persona" && turns[i].text?.trim()) {
        vorher = kurz(turns[i].text);
        break;
      }
    }
    return { turn, erster: kurz(turns[turn].text), vorher };
  };
  for (const z of zitate) {
    const stelle = findeZitatStelle(z.text, turns, { personaName, bevorzugt: "user" });
    if (stelle && turns[stelle.turn]?.role === "user") return stelleBei(stelle.turn);
  }
  for (const z of zitate) {
    const stelle = findeZitatStelle(z.text, turns, { personaName, bevorzugt: "persona" });
    if (!stelle || turns[stelle.turn]?.role !== "persona") continue;
    for (let i = stelle.turn + 1; i < turns.length; i++) {
      if (turns[i].role === "user" && turns[i].text?.trim()) return stelleBei(i);
      if (turns[i].role === "persona") continue;
    }
  }
  return null;
}

/** PURE: Wie viele neue Versuche sind noch frei? */
export function nochmalFrei(stand: NochmalStand | null | undefined): number {
  return Math.max(0, NOCHMAL_MAX_VERSUCHE - (stand?.versuche?.length ?? 0));
}

/**
 * Schalter COACH_NOCHMAL: `admin` (Standard, 05.12.2026: nur Betreiber-Konten, bis der Owner die Oberfläche gesehen
 * hat) | `on` (alle) | `off`.
 */
export function coachNochmalScope(env: Record<string, string | undefined> = process.env): "off" | "admin" | "on" {
  const raw = (env.COACH_NOCHMAL ?? "admin").trim().toLowerCase();
  return raw === "on" ? "on" : raw === "off" ? "off" : "admin";
}

/** PURE: Sieht dieses Konto die Funktion? `istBetreiber` kommt vom Server (ADMIN_EMAILS). */
export function nochmalErlaubt(istBetreiber: boolean, env: Record<string, string | undefined> = process.env): boolean {
  const scope = coachNochmalScope(env);
  return scope === "on" || (scope === "admin" && istBetreiber);
}
