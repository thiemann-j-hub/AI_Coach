/**
 * Gesprächssimulation — Typen (SIM-1).
 *
 * Rollen-DNA-Schema, destilliert aus AC-Rollenübungen
 * (pulsenorth-ops/COACH-SIMULATION-BLUEPRINT.md §2). Zwei-Briefing-Architektur:
 * `candidateBriefing` ist client-sichtbar, `personaDna` verlässt NIE den Server
 * (Anti-Leak) — API-Antworten gehen ausschließlich über `PublicSimulationScenario`.
 */

export type SimulationDifficulty = 1 | 2 | 3;

/**
 * Gesprächssprache einer Simulation (Synthesia-Muster, Owner-Vorgabe 04.08.):
 * Der Übende wählt im Briefing, in welcher Sprache die Persona spricht —
 * unabhängig von der Autorensprache des Szenarios (locale bleibt de/en).
 */
export type SimConversationLocale = "de" | "en" | "es" | "fr";

export interface SimObjection {
  /** Situation, in der der Einwand typischerweise fällt. */
  trigger: string;
  /** Der Einwand in Rollensprache. */
  objection: string;
}

export interface SimCheckpoint {
  id: string;
  /** Prüfbarer Moment fürs Feedback ("Hat der Übende Interesse X aufgedeckt?"). */
  description: string;
}

export interface SimRubricCompetency {
  key: string;
  label: string;
  /**
   * B1 (Welle B, Synthesia-Vergleich §7): relatives Gewicht dieses Ankers im
   * Gesamtscore. Ohne Angabe zählen alle Anker gleich (Gewicht 1). Die
   * Rechnung normalisiert über die BEOBACHTETEN Anker — Ehrlichkeits-Prinzip
   * bleibt: Nicht-Beobachtetes drückt nicht auf 0, sondern verkleinert die Basis.
   */
  weight?: number;
  /**
   * B1: szenariospezifische Bewertungs-Rubrik dieses Ankers — Anweisung an
   * den KI-Bewerter (nicht Feedbacktext), Synthesia-Muster »Rubrik je Skill«.
   * Ohne Angabe gilt allein die generische 1–4-Skala.
   */
  rubric?: string;
}

/** B2: Übungs- vs. Prüfungsmodus (Synthesia-Muster »Retries an/aus«). */
export type SimulationMode = "practice" | "check";

/** B2: Härtegrad der Persona — DNA-Stellschraube, gleiche Situation. */
export type PersonaHardness = "mild" | "standard" | "hart";

/**
 * Faktenblatt-Visualisierung (Owner-Vorgabe 04.08.: »ansprechend
 * visualisieren — beschriftete Grafik«). Autoren-strukturiert, damit der
 * Client beschriftete Mini-Grafiken statt Monospace-Zeilen rendert.
 */
export type FactVisual =
  | {
      kind: "trend";
      title: string;
      /** Einheiten-Suffix an den Wertlabels, z. B. "%". */
      unit?: string;
      note?: string;
      points: Array<{ label: string; value: number; approx?: boolean }>;
    }
  | {
      kind: "bars";
      title: string;
      /** Skala, z. B. 1–4 (min default 0). */
      min?: number;
      max: number;
      unit?: string;
      note?: string;
      items: Array<{ label: string; value: number }>;
    }
  | {
      kind: "kpis";
      title: string;
      note?: string;
      items: Array<{ label: string; value: string; sub?: string }>;
    };

/** Sichtbarer Teil — entspricht der AC-Teilnehmerinstruktion. */
export interface CandidateBriefing {
  yourRole: string;
  relationship: string;
  incidents: string[];
  /** Optionales Faktenblatt (Kennzahlen etc.), zeilenweise. */
  factSheet?: string[];
  /** Beschriftete Grafiken zum Faktenblatt — ersetzen die Zeilenliste im UI. */
  factVisuals?: FactVisual[];
  /** Genau 3 Ziele: Beziehung + Struktur + EIN konkretes Anliegen (AC-Muster). */
  goals: string[];
  timeboxMin: number;
  /**
   * Methoden-Karte (Welle 4, 04.12.2026): die benannte Methode, die dieses Rollenspiel übt, mit zwei bis fünf
   * Schritten. Steht im Briefing über »So gelingt es«. Optional: Szenarien ohne benannte Methode zeigen keine Karte.
   */
  methode?: { name: string; schritte: string[] };
  /**
   * Debrief 2.0 (D3, Kontext-Treppe): »So gelingt es« — 3–4 Autoren-Hinweise
   * zur Gesprächsführung. Bewusst öffentlich (Synthesia-Muster »So gehen Sie
   * vor«): Transparenz über die Erwartung ist Teil der Didaktik. KEINE
   * DNA-Interna (hiddenDrivers/concessionConditions bleiben geheim).
   */
  approachHints?: string[];
  /** Ein Satz »Was dich erwartet« — stimmt aufs Gegenüber ein, ohne zu spoilern. */
  expectation?: string;
  /**
   * Ausführliches Briefing (06.12.2026, Blueprint Nachtrag 3): die ganze Fallakte aus Sicht der lernenden Person,
   * wie die Teilnehmer-Instruktion eines Assessment-Centers. Abschnitte mit Überschrift und Absätzen. Die Tabellen
   * stehen weiter in `factVisuals`. Optional: Die bisherigen Rollenspiele kommen mit dem kurzen Briefing aus.
   */
  langtext?: Array<{ titel: string; absaetze: string[] }>;
}

/**
 * Persona-Stimme (Owner-GO 19.09.2026): Azure-Neural-HD, dieselben drei
 * Stimmen wie die Studio-Videos (Hörtest 08/2026). Client-sicher, damit die
 * Auswahl mit der öffentlichen Szenario-Projektion reisen kann. Fehlt das
 * Feld (Alt-Docs, Builder ohne Auswahl), gilt DEFAULT_PERSONA_VOICE.
 */
export const PERSONA_VOICES = ["seraphina-hd", "florian-hd", "emma-hd"] as const;
export type PersonaVoice = (typeof PERSONA_VOICES)[number];
export const DEFAULT_PERSONA_VOICE: PersonaVoice = "florian-hd";

/** Verdeckter Teil — nur System-Prompt, nie im Client. */
export interface PersonaDna {
  name: string;
  role: string;
  background: string;
  selfImage: string;
  publicBehavior: string[];
  /** Wird NIE direkt ausgesprochen, schimmert nur durch. */
  hiddenDrivers: string[];
  /** Was die Rolle FORDERT/ablehnt. */
  positions: string[];
  /** Was sie WIRKLICH braucht. */
  interests: string[];
  objectionPlaybook: SimObjection[];
  /** Wendepunkte: NUR dann wird die Rolle kooperativer. */
  concessionConditions: string[];
  escalationTriggers: string[];
  personality: { tone: string; quirks: string[] };
  /** Anti-Halluzination: was die Rolle weiß/nicht weiß. */
  knowledgeBounds: string[];
  /** Harte Faktenanker — konsistent halten, nie neu erfinden. */
  facts: string[];
  /** Erster Satz der Rolle beim Gesprächseinstieg. */
  openingLine: string;
  /**
   * Welle 2 (30.10.2026): Freigabe-Regel = Obergrenze der Verschlossenheit. Sagt, SPÄTESTENS wann die
   * Rolle etwas preisgibt oder einlenkt („nie von selbst, nie zurückhalten nach …“). Macht das Gespräch
   * gewinnbar und die Bewertung fair; der Regie-Beobachter und das Spielbuch stützen sich darauf.
   */
  freigabeRegel?: string;
  /**
   * Welle 2: Endbedingungen. Ist eine erfüllt, verabschiedet sich die Rolle und beendet das Gespräch selbst
   * (Werkzeug im Live-Modus, Feld im Textweg). Zeitbox bleibt die Notbremse.
   */
  endbedingungen?: string[];
}

export interface SimulationAssessment {
  competencies: SimRubricCompetency[];
  checkpoints: SimCheckpoint[];
  /**
   * Bestehensgrenze 0–1 für den deterministischen Gesamtscore (Debrief 2.0);
   * ohne Angabe gilt DEFAULT_PASS_THRESHOLD (0.6) aus debrief.ts.
   */
  passThreshold?: number;
  /**
   * B2: strengere Bestehensgrenze im Prüfungsmodus (0–1); ohne Angabe gilt
   * CHECK_PASS_THRESHOLD (0.7) aus debrief.ts.
   */
  checkPassThreshold?: number;
}

/**
 * Wirkungsrichtung des Szenarios (COACH-UX-BLUEPRINT §2.1, Owner 11.08.).
 * Vier feste Kategorien; die Einstiegs-Filterzeile blendet leere aus —
 * `vertrieb`/`stakeholder` warten auf Content, sind aber ab Tag 1 im Vertrag.
 */
export type ScenarioCategory =
  | "mitarbeiterfuehrung"
  | "zusammenarbeit"
  | "vertrieb"
  | "stakeholder";

export const SCENARIO_CATEGORIES: ScenarioCategory[] = [
  "mitarbeiterfuehrung",
  "zusammenarbeit",
  "vertrieb",
  "stakeholder",
];

/** Plattform-Kompetenz-Keys (C1–C10) — nur Sortier-Metadatum, kein Prompt-Einfluss. */
export type CompetencyKey =
  | "C1" | "C2" | "C3" | "C4" | "C5"
  | "C6" | "C7" | "C8" | "C9" | "C10";

export interface SimulationScenario {
  id: string;
  title: string;
  teaser: string;
  conversationType: string;
  difficulty: SimulationDifficulty;
  durationMin: number;
  /** V1: Szenario-Inhalte bewusst Deutsch (Materialtreue); UI-Chrome ist ×7 lokalisiert. */
  locale: "de" | "en";
  /**
   * B2: Zeitbox im Prüfungsmodus (Minuten); ohne Angabe gilt durationMin.
   * Synthesia-Erfahrungswert: Prüfungen etwas kürzer und fokussierter.
   */
  checkDurationMin?: number;
  /** Wirkungsrichtung fürs Einstiegs-Raster (Blueprint §2.1). */
  category: ScenarioCategory;
  /**
   * Welche C-Kompetenzen dieses Szenario primär trainiert (1–3 Einträge).
   * PROVISORISCH aus goals/checkpoints abgeleitet (Blueprint §2.2, E3):
   * falsche Werte verschlechtern nur die Empfehlungs-Sortierung, nie Daten.
   */
  competencyFocus?: CompetencyKey[];
  /**
   * Öffentliche Persona-Angaben (Name/Rolle stehen auch im Briefing). `liveVoice` = Gemini-Live-Stimme (Builder-Wahl, 28.10.).
   * `firma` (Paket 1, S19/C27, 12.11.2026) = Firma, bei der die Rolle arbeitet. Fehlt sie, gilt für eingebaute Szenarien
   * die Übungsfirma NorthBay Foods; Kunden- und Privatszenarien bekommen dann keine Firma. Bewusst hier und nicht in der
   * DNA: die DNA bindet die vorbereiteten Spielbücher (spielbuchHash).
   */
  persona: { name: string; role: string; voice?: PersonaVoice; liveVoice?: string; firma?: string };
  /**
   * Welle 3 (30.10.2026): Persönlichkeits-Variante eines Grundszenarios — gleiche Fakten, Ziele und Messlatte,
   * anderes Gegenüber (Motive, Ton, Einwände). `von` = Id des Grundszenarios; der Katalog zeigt Varianten als
   * Auswahl an der Grundkarte, Porträt und Spielbuch-Stimme kommen vom Grundszenario, wenn nichts Eigenes da ist.
   */
  variante?: { von: string; name: { de: string; en: string } };
  candidateBriefing: CandidateBriefing;
  personaDna: PersonaDna;
  assessment: SimulationAssessment;
  /**
   * Lange Rolle (06.12.2026, Blueprint Nachtrag 2 und 3): die Rolle als Fließtext nach Art des Assessment-Centers.
   * Der Server setzt die Anweisung zusammen aus dem festen Rahmen, `ansprache`, `rolle`, `verhalten` (höchstens
   * acht Sätze) und dem Schlusssatz zur Länge (src/ai/flows/simulation-rolle-lang.ts). Solche Rollenspiele spielt
   * Claude Sonnet; Spielbuch, Öffnungsstufen, Zwischenrufe und die Ende-Prüfung entfallen. Verlässt NIE den Server.
   * `haerte` (08.12.2026): eigener Absatz dieses Rollenspiels für „Sanft“ und „Hart“; fehlt er, gilt der allgemeine Satz.
   */
  rolleLang?: { ansprache: string; rolle: string; verhalten: string[]; haerte?: { mild?: string; hart?: string } };
  /** Nur für Betreiber-Konten sichtbar und startbar (Schalter COACH_LANGROLLE), solange der Owner nicht abgenommen hat. */
  nurBetreiber?: boolean;
  /** Porträt eines anderen eingebauten Rollenspiels verwenden (Id), solange es kein eigenes gibt. */
  portraitVon?: string;
  /** Eigene Obergrenze der Beiträge je Gespräch (Standard SIM_MAX_USER_TURNS); für lange Übungen. */
  maxUserTurns?: number;
}

/** Projektion ohne personaDna — das Einzige, was API-Routen ausliefern dürfen. */
export interface PublicSimulationScenario {
  id: string;
  title: string;
  teaser: string;
  conversationType: string;
  difficulty: SimulationDifficulty;
  durationMin: number;
  /** B2: Zeitbox im Prüfungsmodus (Minuten), falls abweichend. */
  checkDurationMin?: number;
  locale: "de" | "en";
  category: ScenarioCategory;
  competencyFocus?: CompetencyKey[];
  persona: { name: string; role: string; voice?: PersonaVoice; liveVoice?: string; firma?: string };
  variante?: { von: string; name: { de: string; en: string } };
  candidateBriefing: CandidateBriefing;
  competencies: SimRubricCompetency[];
  /**
   * Sprechweg „Kette“ (06.12.2026): Spracherkennung → Sonnet → Stimme, Satz für Satz, statt des Live-Modells.
   * Gesetzt bei Rollenspielen mit langer Rolle.
   */
  sprechweg?: "kette";
  portraitVon?: string;
  maxUserTurns?: number;
}

export interface SimulationTurn {
  role: "user" | "persona";
  text: string;
  ts: string;
  /**
   * 11.12.2026: Der Beitrag wurde gesprochen und von der Spracherkennung mitgeschrieben (Sprechweg Kette).
   * Der Richter erfährt es, damit ein Hörfehler nicht als falsche Aussage der lernenden Person zählt.
   */
  gesprochen?: boolean;
}
