import { describe, expect, it } from "vitest";
import { getScenario } from "@/lib/simulation/scenarios";
import { buildPersonaSystemPrompt, stufenMarker } from "./simulation-persona";

/**
 * 05.12.2026 (Nordskills Schritt 6, „Regie hörbarer“). Messung vorher an 14 Rollenspielen: Einem bequemen Gegenüber
 * („Was schlagen Sie vor?“) nahm die Rolle in 9 Gesprächen die Arbeit ab, und ihre Antworten waren auf jeder Stufe
 * gleich lang. Beides steht jetzt fest in jeder Rollenanweisung, für Schreibweg und Sprachweg.
 */
describe("Rollenanweisung: nicht die Arbeit des Gegenübers machen, Stufen hörbar", () => {
  const lang = getScenario("sim-peer-lang")!;
  const stone = getScenario("sim-appraisal-stone")!;
  const de = buildPersonaSystemPrompt(lang);
  const en = buildPersonaSystemPrompt(stone);

  it("jede Rolle trägt die Regel: Lösung und nächster Schritt kommen vom Gegenüber; die Frage geht zurück", () => {
    expect(de).toContain("Die Arbeit deines Gegenübers machst du nicht");
    expect(de).toContain("gibst du die Frage zurück und entwirfst keinen Plan");
    expect(de).toContain("Was noch nicht verdient ist, sagst du noch nicht zu.");
    // Szenarien, die ein eigenes Angebot der Rolle vorsehen, behalten es.
    expect(de).toContain("Ausnahme: Deine Öffnungs-Bedingungen oder dein Spielbuch sehen ausdrücklich vor");
    expect(en).toContain("You do not do the work of your counterpart");
    expect(en).toContain("hand the question back and do not draft a plan");
  });

  it("jede Rolle kennt die vier Stufen mit Länge und Haltung, und das Spielbuch geht vor", () => {
    expect(de).toContain("STUFEN DEINER ÖFFNUNG");
    expect(de).toContain("Stufe 0, verschlossen: knapp, ein bis zwei Sätze.");
    expect(de).toContain("Stufe 1, ein Spalt: zwei bis drei Sätze.");
    expect(de).toContain("Stufe 3, offen: Du sagst zu, was verdient ist");
    expect(de).toContain("Beschreibt dein Spielbuch die Stufen genauer, gilt das Spielbuch.");
    expect(en).toContain("LEVELS OF OPENING UP");
    expect(en).toContain("Level 0, guarded: brief, one or two sentences.");
    // Reihenfolge: Stufen stehen bei den Bedingungen, vor dem Tonfall.
    expect(de.indexOf("STUFEN DEINER ÖFFNUNG")).toBeGreaterThan(de.indexOf("ESKALATIONS-TRIGGER"));
    expect(de.indexOf("STUFEN DEINER ÖFFNUNG")).toBeLessThan(de.indexOf("TONFALL:"));
  });

  it("Marker je Beitrag: die Rolle erfährt ihre Stufe mit der Länge, die dazu gehört", () => {
    expect(stufenMarker(lang, 0)).toBe("[REGIE — nicht Teil des Gesprächs, nie vorlesen: Du stehst auf Stufe 0 (verschlossen: höchstens zwei kurze Sätze, kein eigener Vorschlag).]");
    expect(stufenMarker(lang, 2)).toContain("Stufe 2 (im Gespräch: bis zu vier Sätze, hörbar zugewandter)");
    expect(stufenMarker(lang, 7)).toContain("Stufe 3 (offen: konkret und verbindlich)");
    expect(stufenMarker(stone, 1)).toBe("[STAGE NOTE — not part of the conversation, never read it out: you are at level 1 (a crack: two or three sentences, only what was asked, no proposal of your own).]");
  });

  it("eine ehrliche Entschuldigung wird in einem Satz angenommen (Reparatur)", () => {
    expect(de).toContain("Eine ehrliche Entschuldigung nimmst du in einem Satz an und trägst nichts nach.");
    expect(en).toContain("You accept a sincere apology in one sentence and hold no grudge.");
  });
});
