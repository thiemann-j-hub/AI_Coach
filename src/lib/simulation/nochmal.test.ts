import { describe, expect, it } from "vitest";
import { NOCHMAL_MAX_VERSUCHE, NOCHMAL_ZUG_ZEICHEN, coachNochmalScope, findeHebelStelle, nochmalErlaubt, nochmalFrei, type NochmalVersuch } from "./nochmal";

/**
 * „Diese Stelle noch einmal üben“ (Nordskills-Auswertung, Schritt 3, 05.12.2026): Die Stelle ist der Beitrag der
 * Person, den der „Größte Hebel“ wörtlich zitiert. Server und Seite finden sie mit derselben Funktion.
 */
describe("Stelle des größten Hebels", () => {
  const turns = [
    { role: "persona", text: "Hallo, Du wolltest mich sprechen?" },
    { role: "user", text: "Ja. Es geht um die Präsentation von letzter Woche." },
    { role: "persona", text: "Ich kam mir vor dem Vertrieb ein bisschen vorgeführt vor." },
    { role: "user", text: "Ich wollte nur helfen, die Zeit lief uns davon. Das war nicht böse gemeint." },
    { role: "persona", text: "Schon gut." },
  ];
  const hebel =
    "Als Merle sagte, sie habe sich „vorgeführt“ gefühlt, hast Du Dich erklärt: „Ich wollte nur helfen, die Zeit lief uns davon.“ Das führte dazu, dass sie sich zurückzog. Wirksamer wäre: „Wie war das in dem Moment für Dich?“";

  it("nimmt das erste Zitat, das in einem Beitrag der Person steht, samt dem Satz der Rolle davor", () => {
    expect(findeHebelStelle(hebel, turns, "Merle Jansen")).toEqual({
      turn: 3,
      erster: "Ich wollte nur helfen, die Zeit lief uns davon. Das war nicht böse gemeint.",
      vorher: "Ich kam mir vor dem Vertrieb ein bisschen vorgeführt vor.",
    });
  });

  it("zitiert der Hebel nur die Rolle, ist die Stelle die Antwort der Person direkt danach", () => {
    // „Als Merle sagte …, hast Du Dich erklärt“: gemeint ist der Beitrag nach ihrem Satz.
    const nurRolle = "Als Merle sagte: „Ich kam mir vor dem Vertrieb ein bisschen vorgeführt vor“, hast Du Dich erklärt. Wirksamer wäre: „Wie war das in dem Moment für Dich?“";
    expect(findeHebelStelle(nurRolle, turns, "Merle Jansen")).toMatchObject({ turn: 3, vorher: "Ich kam mir vor dem Vertrieb ein bisschen vorgeführt vor." });
    // Der letzte Satz der Rolle hat keine Antwort mehr: keine Stelle.
    expect(findeHebelStelle("Am Ende sagte Merle nur noch „Schon gut.“, und Du hast es stehen lassen.", turns, "Merle Jansen")).toBeNull();
  });

  it("Beispielsätze des Coaches, die nie fielen, zählen nicht", () => {
    expect(findeHebelStelle("Wirksamer wäre: „Wie war das in dem Moment für Dich?“", turns, "Merle Jansen")).toBeNull();
    expect(findeHebelStelle("Ohne wörtliches Zitat gibt es keine Stelle.", turns, "Merle Jansen")).toBeNull();
    expect(findeHebelStelle(hebel, [], "Merle Jansen")).toBeNull();
    expect(findeHebelStelle(null, turns, "Merle Jansen")).toBeNull();
  });

  it("ohne Satz der Rolle davor bleibt `vorher` leer, und ein langer Beitrag wird gekürzt", () => {
    const frueh = [{ role: "user", text: "Ich wollte nur helfen, die Zeit lief uns davon." }, ...turns.slice(2)];
    expect(findeHebelStelle(hebel, frueh, "Merle Jansen")).toMatchObject({ turn: 0, vorher: null });
    const lang = [turns[0], { role: "user", text: "Ich wollte nur helfen, die Zeit lief uns davon. " + "Und noch etwas. ".repeat(120) }];
    const s = findeHebelStelle(hebel, lang, "Merle Jansen")!;
    expect(s.erster.length).toBeLessThanOrEqual(NOCHMAL_ZUG_ZEICHEN + 2);
    expect(s.erster.endsWith("…")).toBe(true);
  });
});

describe("Grenzen und Schalter", () => {
  const v = (n: number): NochmalVersuch[] => Array.from({ length: n }, () => ({ text: "x", besser: "y", offen: "", wirksamer: true, at: "t" }));

  it("drei neue Versuche je Auswertung", () => {
    expect(NOCHMAL_MAX_VERSUCHE).toBe(3);
    expect(nochmalFrei(null)).toBe(3);
    expect(nochmalFrei({ turn: 3, versuche: v(2) })).toBe(1);
    expect(nochmalFrei({ turn: 3, versuche: v(5) })).toBe(0);
  });

  it("Schalter COACH_NOCHMAL: Standard nur Betreiber-Konten, `on` für alle, `off` für niemanden", () => {
    expect(coachNochmalScope({})).toBe("admin");
    expect(coachNochmalScope({ COACH_NOCHMAL: " ON " })).toBe("on");
    expect(coachNochmalScope({ COACH_NOCHMAL: "off" })).toBe("off");
    expect(coachNochmalScope({ COACH_NOCHMAL: "quatsch" })).toBe("admin");
    expect(nochmalErlaubt(true, {})).toBe(true);
    expect(nochmalErlaubt(false, {})).toBe(false);
    expect(nochmalErlaubt(false, { COACH_NOCHMAL: "on" })).toBe(true);
    expect(nochmalErlaubt(true, { COACH_NOCHMAL: "off" })).toBe(false);
  });
});
