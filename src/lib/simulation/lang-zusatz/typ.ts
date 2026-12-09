/**
 * Was eine Übung aus dem Zwölfer-Set neben den übertragenen Texten (scenarios-lang-texte.ts) braucht und nicht in
 * der Arbeitsfassung steht: der Text der Katalogkarte, die Kacheln fürs Faktenblatt und der kurze Charakterbogen.
 *
 * Regel für die Kacheln (getestet in simulation-rolle-lang.test.ts): Sie zeigen nur Angaben, die auch in der
 * Fallakte oder in den Belegen der lernenden Person stehen. Verdeckte Angaben der Rolle gehören nicht hinein.
 */
import type { FactVisual, PersonaDna } from "../types";

export interface LangZusatz {
  teaser: string;
  factVisuals: FactVisual[];
  dna: Omit<PersonaDna, "name" | "role" | "objectionPlaybook" | "facts" | "openingLine">;
}
