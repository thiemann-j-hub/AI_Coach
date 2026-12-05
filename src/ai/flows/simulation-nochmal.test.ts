import { beforeEach, describe, expect, it, vi } from "vitest";

// Keine echte KI: der Aufruf des Vergleichs ist ersetzt.
const h = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@/ai/genkit", () => ({ ai: { generate: (...a: unknown[]) => h.generate(...a), definePrompt: vi.fn() } }));

import { buildNochmalPrompt, vergleicheNochmal } from "./simulation-nochmal";

const basis = {
  personaName: "Merle Jansen",
  hebel: "Als Merle sagte, sie habe sich vorgeführt gefühlt, hast Du Dich erklärt. Wirksamer wäre, nach der Wirkung zu fragen.",
  vorher: "Ich kam mir vor dem Vertrieb ein bisschen vorgeführt vor.",
  erster: "Ich wollte nur helfen, die Zeit lief uns davon.",
  neu: "Das tut mir leid. Wie war das in dem Moment für Dich?",
  fruehere: [] as string[],
};

/**
 * Vergleich „erster Versuch, neuer Versuch“ (Nordskills Schritt 3, 05.12.2026). Bei Nordskills erfand der gesprochene
 * Coach an dieser Stelle Dinge und nannte Zahlen, die nicht stimmten. Deshalb: nur was dasteht, keine Punkte.
 */
describe("Vergleich für „Diese Stelle noch einmal üben“", () => {
  beforeEach(() => h.generate.mockReset());

  it("der Auftrag trägt Hebel, Satz der Rolle und beide Versuche, alles Geschriebene gezäunt", () => {
    const p = buildNochmalPrompt({ ...basis, outputLanguage: "Deutsch" });
    expect(p).toContain("GRÖSSTER HEBEL DER AUSWERTUNG");
    expect(p).toContain(basis.hebel);
    expect(p).toContain("MERLE JANSEN SAGTE VOR DER STELLE");
    expect(p).toContain(basis.vorher);
    expect(p).toContain("ERSTER VERSUCH");
    expect(p).toContain(basis.erster);
    expect(p).toContain("NEUER VERSUCH");
    expect(p).toContain(basis.neu);
    // Nutzertext steht zwischen Marken und ist als Daten gekennzeichnet (wie beim Selbstbild).
    expect(p).toMatch(/<NEUER_VERSUCH>[\s\S]*Wie war das in dem Moment für Dich\?[\s\S]*<\/NEUER_VERSUCH>/);
    expect(p).toMatch(/<ERSTER_VERSUCH>[\s\S]*<\/ERSTER_VERSUCH>/);
    expect(p).not.toContain("FRÜHERE NEUE VERSUCHE");
  });

  it("die Regeln gegen Erfinden und Überbewerten stehen drin", () => {
    const p = buildNochmalPrompt({ ...basis, outputLanguage: "Deutsch" });
    expect(p).toContain("Stütze dich nur auf das, was wörtlich in den Versuchen steht.");
    expect(p).toContain("Erfinde keine Reaktion von Merle Jansen");
    expect(p).toContain("Leite keine Gefühle, Absichten oder Haltungen ab");
    expect(p).toContain("UNTERSCHEIDE: Verstehen zeigen ist nicht zustimmen. Etwas ankündigen ist nicht es tun.");
    expect(p).toContain("keine Punkte, keine Prozentzahlen, keine Noten");
    expect(p).toContain("besser und offen auf Deutsch.");
  });

  it("frühere neue Versuche stehen zur Einordnung dabei; ohne Satz der Rolle steht das da", () => {
    const p = buildNochmalPrompt({ ...basis, vorher: "", fruehere: ["Entschuldige bitte."], outputLanguage: "Englisch" });
    expect(p).toContain("FRÜHERE NEUE VERSUCHE");
    expect(p).toMatch(/<VERSUCH_2>[\s\S]*Entschuldige bitte\.[\s\S]*<\/VERSUCH_2>/);
    expect(p).toContain("(kein Satz davor)");
    expect(p).toContain("besser und offen auf Englisch.");
  });

  it("liefert zwei kurze Sätze; ohne Denken, mit der Anrede-Regel", async () => {
    h.generate.mockResolvedValue({ output: { wirksamer: true, besser: " Du fragst jetzt nach der Wirkung („Wie war das“). ", offen: "Offen bleibt, was Du künftig anders machst." } });
    expect(await vergleicheNochmal({ ...basis, lang: "de" })).toEqual({
      wirksamer: true,
      besser: "Du fragst jetzt nach der Wirkung („Wie war das“).",
      offen: "Offen bleibt, was Du künftig anders machst.",
    });
    const arg = h.generate.mock.calls[0][0] as { system: string; config: { thinkingConfig: { thinkingBudget: number } } };
    expect(arg.config.thinkingConfig.thinkingBudget).toBe(0);
    expect(arg.system.length).toBeGreaterThan(20);
  });

  it("leere Antwort wirft (dann wird nichts gespeichert); fehlendes `offen` ist erlaubt", async () => {
    h.generate.mockResolvedValue({ output: { wirksamer: false, besser: "  ", offen: "" } });
    await expect(vergleicheNochmal(basis)).rejects.toThrow();
    h.generate.mockResolvedValue({ output: null });
    await expect(vergleicheNochmal(basis)).rejects.toThrow();
    h.generate.mockResolvedValue({ output: { wirksamer: false, besser: "Der neue Versuch erklärt wieder, statt zu fragen." } });
    expect(await vergleicheNochmal(basis)).toEqual({ wirksamer: false, besser: "Der neue Versuch erklärt wieder, statt zu fragen.", offen: "" });
  });
});
