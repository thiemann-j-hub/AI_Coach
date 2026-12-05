import { beforeEach, describe, expect, it, vi } from "vitest";

// Keine echte KI: der Aufruf des Beobachters ist ersetzt.
const h = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@/ai/genkit", () => ({ ai: { generate: (...a: unknown[]) => h.generate(...a) } }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), api: vi.fn(), apiError: vi.fn(), info: vi.fn(), error: vi.fn() } }));

import { getScenario } from "@/lib/simulation/scenarios";
import { beobachteRegie, buildRegiePrompt, halteNotiz, mitReparaturVorbehalt, regieVerlaufText, reparaturNotiz, type RegieStand } from "./simulation-regie";

const lang = getScenario("sim-peer-lang")!;
const stone = getScenario("sim-appraisal-stone")!;
const turns = [
  { role: "persona" as const, text: "Worum geht es Ihnen konkret?", ts: "t0" },
  { role: "user" as const, text: "Das war unfair von mir, das nehme ich zurück.", ts: "t1" },
];
const stand = (x: Partial<RegieStand>): RegieStand => ({ stufe: 1, erfuellt: [], eskaliert: false, notiz: "", turn: 2, ts: "t", ...x });
const antwort = (x: Record<string, unknown>) => ({ output: { stufe: 1, erfuellt: [], eskaliert: false, notiz: "", vorschnell: false, fehlt: "", ...x } });

/**
 * 05.12.2026 (Nordskills Schritt 6). Messung vorher: Die Spielleitung zählte Bedingungen als erfüllt, die die Rolle
 * selbst erfüllt hatte (Falk: Stufe 3 und „Ziel“ nach vier Rückfragen der Person). Und eine Entschuldigung nach einer
 * Abwertung war nirgends vermerkt.
 */
describe("Spielleitung: wer erfüllt, Reparatur", () => {
  beforeEach(() => h.generate.mockReset());

  it("der Auftrag sagt: nur eigenes Verhalten der Person zählt, eine bloße Rückfrage erfüllt nichts", () => {
    const p = buildRegiePrompt(lang, turns, null);
    expect(p).toContain("WER ERFÜLLT: Nur eigenes Verhalten der lernenden Person erfüllt eine Bedingung.");
    expect(p).toContain("Was die Rolle selbst vorgeschlagen, erklärt oder angeboten hat, zählt nicht");
    expect(p).toContain("»Was schlagen Sie vor?«");
    expect(p).toContain("oder hat sie selbst die Lösung, das Zugeständnis oder den nächsten Schritt vorgeschlagen");
    expect(p).toContain("REPARATUR:");
  });

  it("Reparatur nach einer Eskalation: feste Notiz, Vermerk am Stand, der Vorfall ist erledigt", async () => {
    h.generate.mockResolvedValue(antwort({ stufe: 1, reparatur: true, notiz: "Modelltext, der nicht gebraucht wird" }));
    const s = await beobachteRegie({ scenario: lang, turns, bisher: stand({ stufe: 0, eskaliert: true, vorfall: true }) });
    expect(s).toMatchObject({ stufe: 1, repariert: true, notiz: reparaturNotiz(lang, 1) });
    expect(s?.vorfall).toBeUndefined();
    expect(s?.notiz).toContain("Nimm sie in einem Satz an, trag nichts nach");
  });

  it("die Entschuldigung darf auch einen Beitrag später kommen: der Vorfall bleibt so lange offen", async () => {
    h.generate.mockResolvedValue(antwort({ stufe: 0 }));
    const offen = await beobachteRegie({ scenario: lang, turns, bisher: stand({ stufe: 0, eskaliert: true }) });
    expect(offen?.vorfall).toBe(true);
    expect(offen?.repariert).toBeUndefined();
    h.generate.mockResolvedValue(antwort({ stufe: 1, reparatur: true }));
    expect(await beobachteRegie({ scenario: lang, turns, bisher: offen })).toMatchObject({ repariert: true });
  });

  it("ohne Vorfall gibt es keine Reparatur, und ein Zug, der wieder eskaliert, repariert nichts", async () => {
    h.generate.mockResolvedValue(antwort({ reparatur: true }));
    const ohne = await beobachteRegie({ scenario: lang, turns, bisher: stand({}) });
    expect(ohne?.repariert).toBeUndefined();
    expect(ohne?.notiz).toBe("");
    h.generate.mockResolvedValue(antwort({ stufe: 0, reparatur: true, eskaliert: true, notiz: "Eskalation: wieder ein Vorwurf." }));
    const wieder = await beobachteRegie({ scenario: lang, turns, bisher: stand({ eskaliert: true, vorfall: true }) });
    expect(wieder).toMatchObject({ eskaliert: true, vorfall: true });
    expect(wieder?.notiz).toMatch(/^Eskalation: wieder ein Vorwurf\. Nimmt dein Gegenüber das im nächsten Beitrag ehrlich zurück/);
    expect(wieder?.repariert).toBeUndefined();
  });

  it("jede Eskalations-Notiz trägt den Vorbehalt für die Entschuldigung (die Notiz kommt einen Beitrag später an)", async () => {
    // Messung: Auf die Entschuldigung antwortete die Rolle noch mit der Anweisung zur Abwertung davor.
    const n = mitReparaturVorbehalt(lang, "Eskalation: Unterstellung. Du wirst eisig und beendest fast das Gespräch.");
    expect(n).toContain("Du wirst eisig und beendest fast das Gespräch. Nimmt dein Gegenüber das im nächsten Beitrag ehrlich zurück, gilt diese Notiz nicht mehr");
    expect(n).toContain("nimmst du die Entschuldigung in einem Satz an und sprichst weiter");
    expect(mitReparaturVorbehalt(lang, "  ")).toMatch(/^Eskalation\. Nimmt dein Gegenüber/);
    expect(mitReparaturVorbehalt(stone, "Escalation: blanket accusation.")).toContain("this note no longer applies: accept the apology in one sentence");
    // Ohne Eskalation bleibt die Notiz, wie sie ist.
    h.generate.mockResolvedValue(antwort({ stufe: 2, notiz: "Du stehst jetzt auf Stufe 2." }));
    expect((await beobachteRegie({ scenario: lang, turns, bisher: stand({}) }))?.notiz).toBe("Du stehst jetzt auf Stufe 2.");
  });

  it("der Richter sieht die Reparatur im Öffnungsverlauf, in beiden Sprachen", () => {
    const regie = [stand({ stufe: 0, eskaliert: true, turn: 6 }), stand({ stufe: 1, repariert: true, turn: 8 })];
    const de = regieVerlaufText(regie, "de");
    expect(de).toContain("Zug 6: Stufe 0, Eskalation");
    expect(de).toContain("Zug 8: Stufe 1, die lernende Person nahm eine Abwertung ehrlich zurück (Reparatur)");
    expect(regieVerlaufText(regie, "en")).toContain("turn 8: level 1, the learner sincerely took a slight back (repair)");
    expect(reparaturNotiz(stone, 2)).toContain("Accept it in one sentence");
  });

  it("Halte-Notiz: kein doppelter Punkt mehr, und die Rolle schlägt nichts selbst vor", () => {
    const n = halteNotiz(lang, 0, "Nach dem Test fragen, statt nur vage nach dem Vorgehen zu fragen.", true);
    expect(n).not.toContain("..");
    expect(n).toContain("Es fehlt: Nach dem Test fragen, statt nur vage nach dem Vorgehen zu fragen. Bleib");
    expect(n).toContain("Die Lösung und den nächsten Schritt schlägst du nicht selbst vor; gib die Frage zurück.");
    expect(halteNotiz(stone, 1, "", false)).toContain("Do not propose the solution or the next step yourself");
  });
});
