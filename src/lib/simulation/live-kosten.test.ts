import { describe, expect, it } from "vitest";
import { computeDebrief } from "./debrief";
import { LIVE_STILLE_STANDARD_MS, coachLiveStilleMs } from "./flags";
import { LIVE_PREISE_STANDARD, liveKostenUsd, livePreise, verbrauchAusMeldung, verbrauchPlus } from "./live-kosten";
import { bestimmeErgebnis, tatsachenText, zielVonRolle } from "./tatsachen";
import { zeitLiefAb } from "./zeit";

/**
 * Absichern (04.12.2026, Nordskills-Auswertung Schritt 1): Verbrauch und Kosten des Sprachwegs, Sprechpause als Zahl,
 * Zeitende ohne Abschied, „Ziel erreicht“ ohne Prüfung und die Regel, wann das Ziel das Urteil hebt.
 */
describe("Verbrauch des Sprachwegs", () => {
  it("trennt eine Meldung des Live-Modells nach Text und Ton; Denk-Tokens zählen zur Text-Ausgabe", () => {
    // Messlauf vom 04.12.2026, zweite Antwort.
    const m = verbrauchAusMeldung({
      promptTokenCount: 6058,
      responseTokenCount: 329,
      thoughtsTokenCount: 107,
      promptTokensDetails: [{ modality: "AUDIO", tokenCount: 462 }, { modality: "TEXT", tokenCount: 5596 }],
      responseTokensDetails: [{ modality: "TEXT", tokenCount: 72 }, { modality: "AUDIO", tokenCount: 257 }],
    });
    expect(m).toEqual({ textEin: 5596, audioEin: 462, textAus: 179, audioAus: 257, videoAus: 0 });
  });

  it("ohne Aufteilung zählt die Eingabe als Text und die Antwort als Ton; leere Meldungen entfallen", () => {
    expect(verbrauchAusMeldung({ promptTokenCount: 100, responseTokenCount: 40, toolUsePromptTokenCount: 5 })).toEqual({ textEin: 105, audioEin: 0, textAus: 0, audioAus: 40, videoAus: 0 });
    expect(verbrauchAusMeldung(undefined)).toBeNull();
    expect(verbrauchAusMeldung({})).toBeNull();
  });

  it("zählt Sitzungen zusammen und rechnet Kosten nach Listenpreis", () => {
    const a = { meldungen: 9, textEin: 51_614, audioEin: 12_175, textAus: 1_280, audioAus: 1_380, verbundenMs: 120_000, tonAusMs: 52_900 };
    // Zwei Minuten Gespräch mit neun Antworten: rund zehn Cent.
    expect(liveKostenUsd(a)).toBeCloseTo(0.0976, 3);
    const summe = verbrauchPlus(a, { meldungen: 1, textEin: 1_000, verbundenMs: 5_000 });
    expect(summe).toMatchObject({ meldungen: 10, textEin: 52_614, audioEin: 12_175, verbundenMs: 125_000, tonAusMs: 52_900 });
    expect(verbrauchPlus(null, null).meldungen).toBe(0);
    expect(liveKostenUsd(null)).toBe(0);
  });

  it("Preise kommen aus COACH_LIVE_PREISE, sonst gilt der Listenpreis", () => {
    expect(livePreise({})).toEqual(LIVE_PREISE_STANDARD);
    expect(livePreise({ COACH_LIVE_PREISE: "1, 4, 5, 16" })).toEqual({ textEin: 1, audioEin: 4, textAus: 5, audioAus: 16, videoAus: 1 });
    expect(livePreise({ COACH_LIVE_PREISE: "1,2,drei,4" })).toEqual(LIVE_PREISE_STANDARD);
    expect(livePreise({ COACH_LIVE_PREISE: "1,2,3" })).toEqual(LIVE_PREISE_STANDARD);
  });
});

describe("Sprechpause als Zahl (COACH_LIVE_STILLE_MS)", () => {
  it("Standard 1200, Grenzen 300 bis 3000, „google“ gibt die Voreinstellung von Google", () => {
    expect(coachLiveStilleMs({})).toBe(LIVE_STILLE_STANDARD_MS);
    expect(LIVE_STILLE_STANDARD_MS).toBe(1200);
    expect(coachLiveStilleMs({ COACH_LIVE_STILLE_MS: "1500" })).toBe(1500);
    expect(coachLiveStilleMs({ COACH_LIVE_STILLE_MS: "50" })).toBe(300);
    expect(coachLiveStilleMs({ COACH_LIVE_STILLE_MS: "9000" })).toBe(3000);
    expect(coachLiveStilleMs({ COACH_LIVE_STILLE_MS: "google" })).toBeNull();
    expect(coachLiveStilleMs({ COACH_LIVE_STILLE_MS: "kurz" })).toBe(LIVE_STILLE_STANDARD_MS);
  });
});

describe("Zeitende ohne Abschied (Schreibweg)", () => {
  const lauf = { createdAt: "2026-12-04T10:00:00.000Z" };
  const um = (min: number) => Date.parse(lauf.createdAt) + min * 60_000;
  const LIMIT = 10 * 60_000;

  it("gilt, wenn die Zeit um ist und der letzte Beitrag im letzten Fünftel lag", () => {
    expect(zeitLiefAb(lauf, LIMIT, um(11), new Date(um(9)).toISOString())).toBe(true);
  });

  it("gilt nicht, solange die Zeit läuft, und nicht, wenn jemand früh aufgehört hat und spät auswertet", () => {
    expect(zeitLiefAb(lauf, LIMIT, um(9.5), new Date(um(9)).toISOString())).toBe(false);
    expect(zeitLiefAb(lauf, LIMIT, um(120), new Date(um(4)).toISOString())).toBe(false);
    expect(zeitLiefAb(lauf, LIMIT, um(11), undefined)).toBe(false);
  });

  it("Coach-Pausen zählen nicht zur Gesprächszeit", () => {
    expect(zeitLiefAb({ ...lauf, pausedMs: 3 * 60_000 }, LIMIT, um(11), new Date(um(10.5)).toISOString())).toBe(false);
  });
});

describe("„Ziel erreicht“: geprüft, ungeprüft, nur laut Richter", () => {
  const geprueft = { ergebnis: "ziel" as const, grund: "Vereinbarung steht." };
  const ungeprueft = { ...geprueft, ungeprueft: true };

  it("die Rolle hat das Ziel freigegeben: geprüft immer, ungeprüft nur mit dem Ja des Richters", () => {
    expect(zielVonRolle({ closedByPersona: geprueft, zielErreicht: null })).toBe(true);
    expect(zielVonRolle({ closedByPersona: ungeprueft, zielErreicht: true })).toBe(true);
    expect(zielVonRolle({ closedByPersona: ungeprueft, zielErreicht: false })).toBe(false);
    expect(zielVonRolle({ closedByPersona: null, zielErreicht: true })).toBe(false);
  });

  it("Ergebnis: ein ungeprüftes Ziel ohne Ja des Richters bleibt offen", () => {
    expect(bestimmeErgebnis({ closedByPersona: ungeprueft, zielErreicht: false })).toBe("offen");
    expect(bestimmeErgebnis({ closedByPersona: ungeprueft, zielErreicht: true })).toBe("ziel");
    expect(bestimmeErgebnis({ closedByPersona: null, zielErreicht: true })).toBe("ziel");
  });

  it("der Richter bekommt ein ungeprüftes Ziel nicht als Tatsache", () => {
    const text = tatsachenText({ personaName: "Katja Brenner", locale: "de", closedByPersona: ungeprueft });
    expect(text).toContain("nicht geprüft");
    expect(text).not.toContain("hat das Ziel freigegeben");
    expect(tatsachenText({ personaName: "Katja Brenner", locale: "de", closedByPersona: geprueft })).toContain("hat das Ziel freigegeben");
  });

  it("Urteil im Übungsmodus: Das Ziel hebt nur, wenn die Rolle es freigegeben hat", () => {
    const schwach = {
      rubric: [{ key: "a", label: "A", score: 2 }, { key: "b", label: "B", score: 2 }],
      checkpoints: [{ id: "x", hit: false }],
      ergebnis: "ziel" as const,
      pruefung: false,
    };
    expect(computeDebrief({ ...schwach, zielVonRolle: true })).toMatchObject({ verdict: "passed", verdictGrund: "ziel", pruefung: false });
    expect(computeDebrief({ ...schwach, zielVonRolle: false })).toMatchObject({ verdict: "failed", verdictGrund: "punkte", ergebnis: "ziel" });
    // Ohne die Angabe (Läufe und Aufrufer von vor dem 04.12.2026) bleibt es beim alten Verhalten.
    expect(computeDebrief(schwach)).toMatchObject({ verdict: "passed", verdictGrund: "ziel" });
  });
});

describe("Avatar-Probe (05.12.2026): Video-Ausgabe", () => {
  it("zählt Video-Tokens der Antwort getrennt und rechnet sie mit 1 Dollar je Million", () => {
    // Gemessen: Eröffnungssatz von Viktor Lang mit Gesicht, 8,7 Sekunden Sprechzeit.
    const m = verbrauchAusMeldung({
      promptTokenCount: 83,
      promptTokensDetails: [{ modality: "TEXT", tokenCount: 83 }],
      responseTokensDetails: [{ modality: "VIDEO", tokenCount: 53_664 }, { modality: "AUDIO", tokenCount: 201 }],
      thoughtsTokenCount: 118,
    })!;
    expect(m).toEqual({ textEin: 83, audioEin: 0, textAus: 118, audioAus: 201, videoAus: 53_664 });
    // 53.664 Video-Tokens kosten rund 5,4 Cent; der Ton dazu rund 0,24 Cent.
    expect(liveKostenUsd({ videoAus: 53_664 })).toBeCloseTo(0.0537, 4);
    expect(liveKostenUsd({ ...m, meldungen: 1, verbundenMs: 0, tonAusMs: 0 })).toBeCloseTo(0.0537 + 0.0024 + 0.0005 + 0.0001, 3);
    // Ein eigener Preis kommt als fünfter Wert; alte Läufe ohne das Feld rechnen wie bisher.
    expect(livePreise({ COACH_LIVE_PREISE: "1,4,5,16,2" }).videoAus).toBe(2);
    expect(liveKostenUsd({ textEin: 1_000_000 })).toBeCloseTo(0.75, 6);
  });
});
