import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import {
  SIMULATION_SCENARIOS,
  SIM_RUBRIC,
  getScenario,
  publicScenario,
  publicScenarios,
} from "./scenarios";

/**
 * Verbots-Test (Owner-Auflage): Das AC-Quellmaterial darf nur ABGEWANDELT
 * verwendet werden — Original-Namen/-Firmen/-Marken dürfen nirgends im
 * Simulations-Modul auftauchen. Maschinell erzwungen statt erinnert.
 */
const FORBIDDEN_ORIGINALS = [
  "Baumann",
  "Foodorest",
  "Canadian Fresh",
  "Halifax",
  "Thunder Bay",
  "Shrimpy",
  "Maremar",
  "Herr Carl",
  "Draak",
  "Brecht",
  "Grey",
  "Bain",
  "Jacobs",
  "Bonamie",
  "SystemSolution",
  "Easy-Error",
  // AC-Korpus 25.09.2026 (30 Ergebnisberichte, Owner ist Urheber): Firmen-,
  // Einheits- und Arbeitgebernamen aus dem Wortlaut — nie im Produkt.
  "Storch",
  "Ciret",
  "GSC",
  "Vaillant",
  "Solar World",
  "Schneider Electric",
  // Nachgeliefertes AC-Material (02.08.2026): Azubi-Peer-Übung, Post-Merger-
  // Teammeeting, Performance-Gespräch + Rollenspieler-Briefings. Regel:
  // Original-Namen ZUERST hierher, dann abwandeln.
  "Redder",
  "FREICAMP",
  "Freicamp",
  "E-Movement",
  "ABACUS",
  "Damis",
  "Amado",
  "Robyn",
  "Tina Anderson",
  "Tim Martin",
  "Näther",
  "Canadian Meat",
  "Stauch",
  "Bierschuppen",
  "Frau König",
  // Rollenspiel AC1 (02.08.2026, Peer-Gespräch Produktlinien/Fuhrpark):
  "Herking",
  "PrimeLube",
  "Mika Wagner",
  "Fliedner",
  "Frau Beck",
  "Lubricants",
  "SolutionConsultants",
  // Employee Appraisal AC2 (02.08.2026, EN High-Performer-Kritikgespräch):
  "Radtke",
  "NoRa",
  "Teuber",
  "Wollner",
  "Bohne",
  "Gerber",
  "Arno Müller",
  "Rudolf",
  "Plant Super",
];

describe("simulation scenarios — Abwandlungs-Auflage", () => {
  const serialized = JSON.stringify(SIMULATION_SCENARIOS);
  const source = readFileSync(join(__dirname, "scenarios.ts"), "utf8");

  it.each(FORBIDDEN_ORIGINALS)("Original '%s' kommt nicht vor", (name) => {
    expect(serialized).not.toContain(name);
    expect(source).not.toContain(name);
  });
});

describe("simulation scenarios — Schema-Vollständigkeit (Rollen-DNA)", () => {
  it("Lerntreppe mit zwei Spuren: jede Stufe 1–3 hat beide Gesprächstypen", () => {
    // Welle 3 (30.10.2026): 8 Bestands-Szenarien + 6 neue (Vertrieb, Stakeholder, Entwicklung, innere Kündigung)
    // + Toni Faber + 8 Persönlichkeits-Varianten (Weber skeptisch/offen, Albrecht fordernd/abgetaucht,
    // Kessler freundlich, Hartmann resigniert, Vogt sanft, Keller gereizt) + 3 Varianten der Bestandsrollen
    // (Morgan abwehrend, Lang polternd, Vance charmant). Welle 4 (04.12.2026): + 6 (Jansen, Rieger, Niemann, Sommer, Kroll, Marten).
    expect(SIMULATION_SCENARIOS).toHaveLength(32);
    const bestand = SIMULATION_SCENARIOS.slice(0, 8);
    expect(bestand.map((s) => s.difficulty).sort()).toEqual([1, 1, 2, 2, 3, 3, 3, 3]);
    for (const stufe of [1, 2, 3]) {
      const types = new Set(
        bestand.filter((s) => s.difficulty === stufe).map(
          (s) => s.conversationType,
        ),
      );
      expect(types.has("mitarbeitergespräch")).toBe(true);
      expect(types.has("kollegengespräch")).toBe(true);
    }
  });

  it.each(SIMULATION_SCENARIOS.map((s) => [s.id, s] as const))(
    "%s: DNA-Pflichtfelder gefüllt",
    (_id, s) => {
      const dna = s.personaDna;
      expect(dna.name.length).toBeGreaterThan(0);
      expect(dna.background.length).toBeGreaterThan(0);
      expect(dna.selfImage.length).toBeGreaterThan(0);
      expect(dna.openingLine.length).toBeGreaterThan(0);
      for (const arr of [
        dna.publicBehavior,
        dna.hiddenDrivers,
        dna.positions,
        dna.interests,
        dna.objectionPlaybook,
        dna.concessionConditions,
        dna.escalationTriggers,
        dna.knowledgeBounds,
        dna.facts,
        dna.personality.quirks,
      ]) {
        expect(arr.length).toBeGreaterThan(0);
      }
      for (const o of dna.objectionPlaybook) {
        expect(o.trigger.length).toBeGreaterThan(0);
        expect(o.objection.length).toBeGreaterThan(0);
      }
    }
  );

  it.each(SIMULATION_SCENARIOS.map((s) => [s.id, s] as const))(
    "%s: Briefing folgt dem AC-Muster (genau 3 Ziele) + Checkpoints vorhanden",
    (_id, s) => {
      expect(s.candidateBriefing.goals).toHaveLength(3);
      expect(s.candidateBriefing.incidents.length).toBeGreaterThanOrEqual(2);
      expect(s.assessment.checkpoints.length).toBeGreaterThanOrEqual(4);
      // Methoden-Karte (04.12.2026): Jedes Standard-Szenario nennt seine Methode mit drei bis fünf Schritten; Varianten erben sie.
      expect(s.candidateBriefing.methode?.name.length ?? 0, `${s.id}: Methode fehlt`).toBeGreaterThan(3);
      expect(s.candidateBriefing.methode?.schritte.length ?? 0).toBeGreaterThanOrEqual(3);
      expect(s.candidateBriefing.methode?.schritte.length ?? 0).toBeLessThanOrEqual(5);
      // Welle 1: 4–5 Anker aus der Fähigkeiten-Bibliothek, gewichtet, mit Vier-Stufen-Rubrik.
      expect(s.assessment.competencies.length).toBeGreaterThanOrEqual(4);
      expect(s.assessment.competencies.length).toBeLessThanOrEqual(5);
      for (const c of s.assessment.competencies) {
        expect(c.weight).toBeGreaterThan(0);
        expect(c.rubric).toContain(s.locale === "en" ? "Levels:" : "Stufen:");
      }
      expect(s.assessment.competencies.reduce((a, c) => a + (c.weight ?? 0), 0)).toBe(100);
      expect(s.assessment.checkPassThreshold).toBeGreaterThan(s.assessment.passThreshold ?? 0);
      expect(s.personaDna.freigabeRegel?.length).toBeGreaterThan(40);
      expect(s.personaDna.endbedingungen?.length).toBe(3);
      expect(SIM_RUBRIC.length).toBe(5);
      // Persona-Angaben im Public-Teil müssen zur DNA passen (kein Drift).
      expect(s.persona.name).toBe(s.personaDna.name);
    }
  );

  it("Checkpoint-ids sind global eindeutig", () => {
    const ids = SIMULATION_SCENARIOS.flatMap((s) =>
      s.assessment.checkpoints.map((c) => c.id)
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("publicScenario — Anti-Leak", () => {
  it("entfernt personaDna vollständig (kein verdecktes Feld im Serialisat)", () => {
    for (const s of SIMULATION_SCENARIOS) {
      const pub = publicScenario(s);
      const json = JSON.stringify(pub);
      expect((pub as unknown as Record<string, unknown>).personaDna).toBeUndefined();
      expect(json).not.toContain("hiddenDrivers");
      expect(json).not.toContain("objectionPlaybook");
      expect(json).not.toContain("concessionConditions");
      expect(json).not.toContain("openingLine");
      // Stichprobe: verdeckte Motive dürfen nicht als Text durchsickern.
      for (const driver of s.personaDna.hiddenDrivers) {
        expect(json).not.toContain(driver);
      }
    }
    expect(publicScenarios()).toHaveLength(SIMULATION_SCENARIOS.length);
  });

  it("getScenario findet per id und liefert null für Unbekanntes", () => {
    expect(getScenario("sim-peer-lang")?.persona.name).toBe("Viktor Lang");
    expect(getScenario("nope")).toBeNull();
  });

  it("reicht category + competencyFocus durch (W1, §2.1/§2.2) — DNA bleibt draußen", () => {
    for (const s of SIMULATION_SCENARIOS) {
      const pub = publicScenario(s);
      expect(pub.category).toBe(s.category);
      expect(pub.competencyFocus).toEqual(s.competencyFocus);
      expect((pub as unknown as Record<string, unknown>).personaDna).toBeUndefined();
    }
  });
});

describe("Szenario-Kategorien + Kompetenz-Fokus (§2.1/§2.2)", () => {
  const VALID_CATEGORIES = [
    "mitarbeiterfuehrung",
    "zusammenarbeit",
    "vertrieb",
    "stakeholder",
  ] as const;

  it("jedes Szenario hat eine gültige Kategorie, 1:1 aus conversationType", () => {
    for (const s of SIMULATION_SCENARIOS) {
      expect(VALID_CATEGORIES).toContain(s.category);
      // Zuordnung (Blueprint §2.1 + Welle 3): Gesprächsart → Kategorie, eindeutig.
      const erwartet: Record<string, string> = {
        mitarbeitergespräch: "mitarbeiterfuehrung",
        entwicklungsgespräch: "mitarbeiterfuehrung",
        kollegengespräch: "zusammenarbeit",
        // Welle 4: Feedback an die eigene Führungskraft (Stefan Rieger).
        feedbackgespräch: "zusammenarbeit",
        kaltakquise: "vertrieb",
        bedarfsgespräch: "vertrieb",
        preisverhandlung: "vertrieb",
        kundengespräch: "stakeholder",
        medieninterview: "stakeholder",
      };
      expect(s.category, `${s.id}: ${s.conversationType}`).toBe(erwartet[s.conversationType]);
    }
  });

  it("competencyFocus: 1–3 gültige C-Keys je Szenario (E3-Provisorium)", () => {
    for (const s of SIMULATION_SCENARIOS) {
      const focus = s.competencyFocus ?? [];
      expect(focus.length).toBeGreaterThanOrEqual(1);
      expect(focus.length).toBeLessThanOrEqual(3);
      for (const c of focus) {
        expect(c).toMatch(/^C(10|[1-9])$/);
      }
    }
  });

  it("jede Kategorie-Konstante hat ein i18n-Label in allen Dictionaries", () => {
    const dictDir = join(__dirname, "..", "..", "i18n", "dictionaries");
    const catKey: Record<(typeof VALID_CATEGORIES)[number], string> = {
      mitarbeiterfuehrung: "catMitarbeiterfuehrung",
      zusammenarbeit: "catZusammenarbeit",
      vertrieb: "catVertrieb",
      stakeholder: "catStakeholder",
    };
    const files = readdirSync(dictDir).filter((f) => f.endsWith(".json"));
    expect(files.length).toBe(22);
    for (const f of files) {
      const dict = JSON.parse(readFileSync(join(dictDir, f), "utf8"));
      for (const cat of VALID_CATEGORIES) {
        const label = dict?.entry?.[catKey[cat]];
        expect(typeof label, `${f}: entry.${catKey[cat]}`).toBe("string");
        expect(String(label).length).toBeGreaterThan(0);
      }
    }
  });
});

// Paket 5, U8 (12.11.2026): Karten und Briefing schrieben „dir“, „deinem“, „dich“ klein, App-Texte und Auswertung „Du“
// groß. Owner-Regel: Du groß. Geprüft wird, was Lernende lesen; die Rollen-DNA (liest nur die KI) bleibt, wie sie ist.
describe("Anrede in den Texten, die Lernende lesen (U8)", () => {
  const KLEIN = /(?<![\p{L}\p{N}])(du|dir|dich|dein|deine|deiner|deinem|deinen|deines)(?![\p{L}\p{N}])/u;
  // Wörtliche Rede einer Figur bleibt, wie sie gesprochen wird (»reiß dich zusammen«).
  const ohneRede = (t: string) => t.replace(/»[^«]*«|„[^“”]*[“”]|“[^”]*”|"[^"]*"/g, " ");

  /** Titel, Karte, Briefing (Situation, Auftrag, Ziele, „So gelingt es“) und Fakten-Kacheln. */
  function lernendenTexte(s: (typeof SIMULATION_SCENARIOS)[number]): Array<[string, string]> {
    const b = publicScenario(s).candidateBriefing;
    const texte: Array<[string, string]> = [
      ["title", s.title],
      ["teaser", s.teaser],
      ["yourRole", b.yourRole],
      ["relationship", b.relationship],
      ["expectation", b.expectation ?? ""],
    ];
    b.incidents.forEach((t, i) => texte.push([`incidents.${i}`, t]));
    b.goals.forEach((t, i) => texte.push([`goals.${i}`, t]));
    (b.approachHints ?? []).forEach((t, i) => texte.push([`approachHints.${i}`, t]));
    if (b.methode) {
      texte.push(["methode.name", b.methode.name]);
      b.methode.schritte.forEach((t, i) => texte.push([`methode.schritte.${i}`, t]));
    }
    (b.factSheet ?? []).forEach((t, i) => texte.push([`factSheet.${i}`, t]));
    (b.factVisuals ?? []).forEach((v, i) => {
      texte.push([`factVisuals.${i}.title`, v.title], [`factVisuals.${i}.note`, v.note ?? ""]);
      for (const it of v.kind === "trend" ? v.points : v.items) {
        texte.push([`factVisuals.${i}.label`, it.label]);
        if ("sub" in it) texte.push([`factVisuals.${i}.sub`, it.sub ?? ""]);
        if (typeof it.value === "string") texte.push([`factVisuals.${i}.value`, it.value]);
      }
    });
    return texte;
  }

  it.each(SIMULATION_SCENARIOS.filter((s) => s.locale === "de").map((s) => [s.id, s] as const))(
    "%s: kein kleines du/dir/dein/dich außerhalb wörtlicher Rede",
    (_id, s) => {
      for (const [feld, text] of lernendenTexte(s)) {
        expect(ohneRede(text), `${s.id} ${feld}: ${text}`).not.toMatch(KLEIN);
      }
    }
  );

  it("der Wächter greift: kleines „dir“ fällt auf, wörtliche Rede nicht", () => {
    expect(ohneRede("ohne Absprache mit dir; die Kapazität fehlt")).toMatch(KLEIN);
    expect(ohneRede("Keine Motivationsrede, kein »reiß dich zusammen«.")).not.toMatch(KLEIN);
    expect(ohneRede("Die Direktorin duldet das nicht, Deine Zusage zählt.")).not.toMatch(KLEIN);
  });

  it("die Rollen-DNA bleibt unberührt: die Rolle spricht weiter so, wie sie spricht", () => {
    // Deniz Roth duzt: seine wörtliche Rede steht in der DNA und behält die kleine Anrede.
    const roth = getScenario("sim-azubi-roth")!;
    expect(JSON.stringify(roth.personaDna)).toMatch(KLEIN);
  });
});

describe("Persona-Stimmen (Owner-GO 19.09.)", () => {
  it("jede eingebaute Persona hat eine Whitelist-Stimme, die mit der öffentlichen Projektion reist", async () => {
    const { PERSONA_VOICES } = await import("./types");
    for (const s of SIMULATION_SCENARIOS) {
      expect(PERSONA_VOICES).toContain(s.persona.voice);
      expect(publicScenario(s).persona.voice).toBe(s.persona.voice);
    }
    // Alex Morgan („Kundenverantwortliche") ist die einzige Frau im Katalog.
    expect(getScenario("sim-coaching-morgan")?.persona.voice).toBe("seraphina-hd");
    expect(getScenario("sim-merge-brandt")?.persona.voice).toBe("florian-hd");
  });
});
