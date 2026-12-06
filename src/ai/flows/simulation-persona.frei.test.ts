import { describe, expect, it } from "vitest";
import { getScenario } from "@/lib/simulation/scenarios";
import { SPIELBUECHER_BUILTIN } from "@/lib/simulation/spielbuecher";
import { coachRolleFrei } from "@/lib/simulation/flags";
import { endeAbgelehntNote } from "./simulation-ende-pruefung";
import { buildFreieRolle, buildPersonaSystemPrompt } from "./simulation-persona";

/**
 * 06.12.2026, freie Rolle. Owner-Befund an seinem eigenen Gespräch mit Merle Jansen: Die Rolle sprach fertige Sätze aus
 * Spielbuch und Einwand-Liste und überging direkte Fragen. Die freie Fassung ist eine kurze Beschreibung von Person und
 * Lage mit den Gesprächsregeln voran; Spielbuch, fertige Sätze, Stufen und Freigabe-Regel fehlen bewusst.
 */
describe("Freie Rolle: kurze Anweisung, Gesprächsregeln voran, kein Drehbuch", () => {
  const jansen = getScenario("sim-feedback-jansen")!;
  const stone = getScenario("sim-appraisal-stone")!;
  const de = buildFreieRolle(jansen, "de", "standard");
  const en = buildFreieRolle(stone, "en", "standard");

  it("die Gesprächsregeln stehen vor allem anderen", () => {
    expect(de).toContain("Jede Antwort beginnt bei dem, was dein Gegenüber gerade gesagt oder gefragt hat");
    expect(de).toContain("Eine Frage beantwortest du, und zwar diese Frage.");
    expect(de).toContain("Will es bei einem Punkt bleiben, ihn abschließen, zusammenfassen oder zurückgehen, gehst du mit.");
    expect(de).toContain("Du sagst nichts zweimal mit denselben Worten.");
    expect(de).toContain("höchstens drei Sätze");
    expect(de.indexOf("SO SPRICHST DU")).toBeLessThan(de.indexOf("WER DU BIST"));
    expect(en).toContain("Every reply starts from what your counterpart has just said or asked");
    expect(en.indexOf("HOW YOU TALK")).toBeLessThan(en.indexOf("WHO YOU ARE"));
  });

  it("kein Drehbuch: weder Spielbuch noch fertige Einwand-Sätze, Stufen, Freigabe-Regel oder Standard-Härte", () => {
    expect(de).not.toContain("SPIELBUCH");
    expect(de).not.toContain("EINWAND-REPERTOIRE");
    expect(de).not.toContain("Ich hab jetzt kein Protokoll geführt");
    expect(de).not.toContain("STUFEN DEINER ÖFFNUNG");
    expect(de).not.toContain("FREIGABE-REGEL");
    expect(de).not.toContain("STANDARD-EINSTELLUNG");
    expect(en).not.toContain("PLAYBOOK");
    expect(en).not.toContain("LEVELS OF OPENING UP");
  });

  it("der Rahmen bleibt: Person, Tatsachen, Anliegen, Öffnen und Verschließen, Ende, Grenzen", () => {
    expect(de).toContain("Du bist Merle Jansen, Produktentwicklerin Tiefkühl-Fertiggerichte bei NorthBay Foods.");
    expect(de).toContain("Konzept zur Salzreduktion: vor vier Wochen abgegeben");
    expect(de).toContain("erfindest keine weiteren Zahlen, Namen, Personen oder Ereignisse");
    expect(de).toContain("Orientierung, kein Ablaufplan");
    expect(de).toContain("Das verschließt dich:");
    expect(de).toContain("Die ausgearbeitete Lösung (Paket, Kompromiss, nächster Schritt mit Termin) entwirfst du nicht für dein Gegenüber");
    expect(de).toContain("=== GESPRÄCHSENDE ===");
    expect(de).toContain("Sag nie, dass du eine KI bist");
    expect(de).toContain("Sprich durchgehend Deutsch");
  });

  it("Härtegrad: Standard fügt nichts hinzu, mild und hart je einen Absatz", () => {
    expect(buildFreieRolle(jansen, "de", "mild")).toContain("SANFTERE EINSTELLUNG");
    expect(buildFreieRolle(jansen, "de", "hart")).toContain("HÄRTERE EINSTELLUNG");
  });

  it("deutlich kürzer als die bisherige Anweisung mit Spielbuch (jedes eingebaute Rollenspiel)", () => {
    for (const id of Object.keys(SPIELBUECHER_BUILTIN)) {
      const s = getScenario(id);
      if (!s) continue;
      const alt = buildPersonaSystemPrompt(s, s.locale, "standard", SPIELBUECHER_BUILTIN[id]?.text ?? null).length;
      const frei = buildFreieRolle(s, s.locale, "standard").length;
      expect(frei, id).toBeLessThan(alt * 0.55);
      expect(frei, id).toBeLessThan(10_500);
    }
  });
});

describe("Schalter COACH_ROLLE", () => {
  it("Standard: nur Betreiber-Konten; on = alle; off = niemand", () => {
    expect(coachRolleFrei(true, {})).toBe(true);
    expect(coachRolleFrei(false, {})).toBe(false);
    expect(coachRolleFrei(false, { COACH_ROLLE: "on" })).toBe(true);
    expect(coachRolleFrei(true, { COACH_ROLLE: "off" })).toBe(false);
    expect(coachRolleFrei(false, { COACH_ROLLE: " Admin " })).toBe(false);
    expect(coachRolleFrei(true, { COACH_ROLLE: "unsinn" })).toBe(true);
  });
});

describe("Abgelehntes Ende in der freien Rolle", () => {
  const jansen = getScenario("sim-feedback-jansen")!;
  it("kein Widerruf: nicht verabschieden, nichts zurücknehmen, normal weitersprechen", () => {
    for (const a of ["verfrueht", "nicht_selbst", undefined] as const) {
      const n = endeAbgelehntNote(jansen, "irgendetwas", a, true);
      expect(n).toContain("nimm nichts zurück");
      expect(n).not.toContain("verlange, was fehlt");
      expect(n).not.toContain("irgendetwas");
    }
  });
  it("erster Vorfall und Entschuldigung behalten ihre eigene Anweisung; ohne freie Rolle ändert sich nichts", () => {
    expect(endeAbgelehntNote(jansen, "", "erster_vorfall", true)).toBe(endeAbgelehntNote(jansen, "", "erster_vorfall"));
    expect(endeAbgelehntNote(jansen, "", "entschuldigt", true)).toBe(endeAbgelehntNote(jansen, "", "entschuldigt"));
    expect(endeAbgelehntNote(jansen, "x", "verfrueht")).toContain("Nimm die Zusage in der Sache zurück");
  });
});
