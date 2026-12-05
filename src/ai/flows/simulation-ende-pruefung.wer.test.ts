import { beforeEach, describe, expect, it, vi } from "vitest";

// Keine echte KI: der Aufruf der Spielleitung ist ersetzt.
const h = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@/ai/genkit", () => ({ ai: { generate: (...a: unknown[]) => h.generate(...a) } }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), api: vi.fn(), apiError: vi.fn(), info: vi.fn(), error: vi.fn() } }));

import { getScenario } from "@/lib/simulation/scenarios";
import { ZIEL_MIN_STUFE, buildEndePruefungPrompt, endeAbgelehntNote, ersterVorfall, pruefeEnde, zielVerfrueht } from "./simulation-ende-pruefung";

const falk = getScenario("sim-peer-falk")!;
const stone = getScenario("sim-appraisal-stone")!;
const turns = [
  { role: "user" as const, text: "Was schlagen Sie denn vor?", ts: "t0" },
  { role: "persona" as const, text: "Ich schlage vor, dass wir eine gemeinsame Datenbasis erstellen.", ts: "t1" },
];
const ziel = { grund: "Gemeinsame Prüfung vereinbart.", ergebnis: "ziel" as const };
const abbruch = { grund: "Persönlicher Vorwurf.", ergebnis: "abbruch" as const };

/**
 * 05.12.2026 (Nordskills Schritt 6). Messung vorher: Ein Gespräch endete mit „Ziel erreicht“, obwohl die Person nur
 * viermal zurückgefragt hatte (die Rolle hatte die Lösung allein entworfen). Fünf von vierzehn Gesprächen endeten
 * nach der ersten Abwertung, eine Entschuldigung war dann nicht mehr möglich.
 */
describe("Torwächter: wer hat es erreicht, erster Vorfall", () => {
  beforeEach(() => h.generate.mockReset());

  it("der Auftrag verlangt einen eigenen Beitrag der Person und beim Ton einen zweiten Vorfall", () => {
    const p = buildEndePruefungPrompt(falk, turns, ziel);
    expect(p).toContain("WER HAT ES ERREICHT:");
    expect(p).toContain("art = nicht_selbst");
    expect(p).toContain("ABBRUCH WEGEN DES TONS:");
    expect(p).toContain("art = erster_vorfall");
    // Der erste Vorfall beendet auch dann nichts, wenn die Endbedingung selbst eine Unterstellung als Grund nennt
    // (Messung: Lang, Reed, Jansen und Vogt gingen sonst weiter nach dem ersten Satz).
    expect(p).toContain("Das gilt AUCH, wenn die Endbedingung selbst eine Abwertung, einen Vorwurf oder eine Unterstellung als Grund nennt");
    expect(p).toContain("Nur Drohungen (z. B. mit Vorgesetzten oder der Zentrale)");
  });

  it("Ziel erst ab Öffnungsstufe 2: ohne KI, aus dem Stand der Spielleitung", () => {
    expect(ZIEL_MIN_STUFE).toBe(2);
    expect(zielVerfrueht(ziel, { stufe: 1, fehlt: "Erfahrung anerkennen." })).toEqual({ erfuellt: false, fehlt: "Erfahrung anerkennen", geprueft: true, ablehnung: "verfrueht" });
    expect(zielVerfrueht(ziel, { stufe: 0 })).toMatchObject({ erfuellt: false, ablehnung: "verfrueht", fehlt: "" });
    // Ab Stufe 2, bei anderen Enden und ohne Stand gibt es keine Aussage; dann prüft die Spielleitung wie bisher.
    expect(zielVerfrueht(ziel, { stufe: 2 })).toBeNull();
    expect(zielVerfrueht(abbruch, { stufe: 0 })).toBeNull();
    expect(zielVerfrueht({ grund: "Tschüss", ergebnis: "verabschiedung" }, { stufe: 0 })).toBeNull();
    expect(zielVerfrueht(ziel, null)).toBeNull();
    const n = endeAbgelehntNote(falk, "Erfahrung anerkennen", "verfrueht");
    expect(n).toContain("sag noch nicht zu: Deine Öffnungs-Bedingungen sind noch nicht erfüllt. Es fehlt: Erfahrung anerkennen. Nimm die Zusage in der Sache zurück");
    expect(endeAbgelehntNote(stone, "", "verfrueht")).toContain("do not commit yet");
  });

  it("Ziel ohne eigenen Beitrag gilt nicht, auch wenn das Modell zugleich „erfüllt“ meldet", async () => {
    h.generate.mockResolvedValue({ output: { erfuellt: true, fehlt: "", art: "nicht_selbst" } });
    expect(await pruefeEnde({ scenario: falk, turns, ende: ziel })).toEqual({ erfuellt: false, fehlt: "", geprueft: true, ablehnung: "nicht_selbst" });
  });

  it("Abbruch nach dem ersten Vorfall gilt nicht; nach dem zweiten gilt er", async () => {
    h.generate.mockResolvedValue({ output: { erfuellt: false, fehlt: "bisher ein Vorfall", art: "erster_vorfall" } });
    expect(await pruefeEnde({ scenario: falk, turns, ende: abbruch })).toMatchObject({ erfuellt: false, ablehnung: "erster_vorfall" });
    h.generate.mockResolvedValue({ output: { erfuellt: true, fehlt: "", art: "erfuellt" } });
    expect(await pruefeEnde({ scenario: falk, turns, ende: abbruch })).toEqual({ erfuellt: true, fehlt: "", geprueft: true });
  });

  it("Abbruch im Beitrag der ersten Eskalation: gilt nicht, ohne KI", () => {
    const esk = { eskaliert: true };
    const ruhig = { eskaliert: false };
    expect(ersterVorfall(abbruch, esk, [ruhig, ruhig])).toEqual({ erfuellt: false, fehlt: "", geprueft: true, ablehnung: "erster_vorfall" });
    expect(ersterVorfall(abbruch, esk, undefined)).toMatchObject({ ablehnung: "erster_vorfall" });
    // Zweite Eskalation, kein Stand dieses Beitrags, keine Eskalation in diesem Beitrag, anderes Ende: keine Aussage.
    expect(ersterVorfall(abbruch, esk, [ruhig, esk])).toBeNull();
    expect(ersterVorfall(abbruch, null, [])).toBeNull();
    expect(ersterVorfall(abbruch, ruhig, [])).toBeNull();
    expect(ersterVorfall(ziel, esk, [])).toBeNull();
  });

  it("Abbruch direkt nach einer ehrlichen Entschuldigung gilt nicht; die Rolle nimmt sie an", async () => {
    expect(buildEndePruefungPrompt(falk, turns, abbruch)).toContain("ENTSCHULDIGUNG: Hat sich die lernende Person in ihrem LETZTEN Beitrag ehrlich entschuldigt");
    h.generate.mockResolvedValue({ output: { erfuellt: true, fehlt: "", art: "entschuldigt" } });
    expect(await pruefeEnde({ scenario: falk, turns, ende: abbruch })).toEqual({ erfuellt: false, fehlt: "", geprueft: true, ablehnung: "entschuldigt" });
    const n = endeAbgelehntNote(falk, "", "entschuldigt");
    expect(n).toContain("Dein Gegenüber hat sich ehrlich entschuldigt. Nimm die Entschuldigung in einem Satz an, trag nichts nach");
    expect(endeAbgelehntNote(stone, "", "entschuldigt")).toContain("has sincerely apologised");
    // Bei einem Ziel-Ende hat der Grund keine Wirkung.
    expect(await pruefeEnde({ scenario: falk, turns, ende: ziel })).toEqual({ erfuellt: true, fehlt: "", geprueft: true });
  });

  it("die Gründe gelten nur für ihre Art des Endes (kein „erster Vorfall“ bei einem Ziel-Ende)", async () => {
    h.generate.mockResolvedValue({ output: { erfuellt: true, fehlt: "", art: "erster_vorfall" } });
    expect(await pruefeEnde({ scenario: falk, turns, ende: ziel })).toEqual({ erfuellt: true, fehlt: "", geprueft: true });
    h.generate.mockResolvedValue({ output: { erfuellt: true, fehlt: "", art: "nicht_selbst" } });
    expect(await pruefeEnde({ scenario: falk, turns, ende: abbruch })).toEqual({ erfuellt: true, fehlt: "", geprueft: true });
  });

  it("alte Antworten ohne art und ohne fehlt laufen weiter", async () => {
    h.generate.mockResolvedValue({ output: { erfuellt: false } });
    expect(await pruefeEnde({ scenario: falk, turns, ende: ziel })).toEqual({ erfuellt: false, fehlt: "", geprueft: true });
  });

  it("die Rolle bekommt je Grund eine eigene Anweisung", () => {
    const erster = endeAbgelehntNote(falk, "egal", "erster_vorfall");
    expect(erster).toContain("Das war der erste Vorfall");
    expect(erster).toContain("gib deinem Gegenüber die Gelegenheit, es zurückzunehmen");
    const selbst = endeAbgelehntNote(falk, "egal", "nicht_selbst");
    expect(selbst).toContain("Die Lösung kam bisher von dir");
    expect(selbst).toContain("Sag noch nicht endgültig zu");
    expect(endeAbgelehntNote(stone, "", "erster_vorfall")).toContain("this was the first incident");
    expect(endeAbgelehntNote(stone, "", "nicht_selbst")).toContain("so far the solution came from you");
    // Ohne besonderen Grund bleibt der bisherige Satz.
    expect(endeAbgelehntNote(falk, "ein Termin")).toContain("Es fehlt: ein Termin.");
  });
});
