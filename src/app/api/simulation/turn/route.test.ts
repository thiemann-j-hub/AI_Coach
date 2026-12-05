import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { SimulationDoc } from "@/lib/server/simulation-store";

/**
 * Paket 1 (12.11.2026): Routen-Test für den Gesprächszug (C23). Anlass war C2: Ein vom Torwächter abgelehntes Ende
 * ging trotzdem an den Browser. Dazu C3 (Züge an den frischen Lauf anhängen, beendete Läufe bleiben beendet),
 * C5 (Begrenzung je Person) und C14 (Beobachter fällt aus, die Antwort geht trotzdem raus).
 * Der echte `simulation-store` läuft gegen einen Speicher im Arbeitsspeicher; jede KI ist ersetzt.
 */
const db = await vi.hoisted(async () => (await import("@/test/sim-speicher")).neuerSimSpeicher());
const h = vi.hoisted(() => ({
  rateKeys: [] as string[],
  runPersonaTurn: vi.fn(),
  beobachteRegie: vi.fn(),
  pruefeEnde: vi.fn(),
  logApi: vi.fn(),
}));

vi.mock("@/lib/cosmos", () => db.cosmos);
vi.mock("@/lib/server/radar-emit", () => ({ deleteCoachMeasurement: async () => undefined }));
vi.mock("@/lib/api-auth", () => ({ requireAuth: async () => ({ uid: "u1", email: "a@example.com", oid: "oid-1" }) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (key: string) => {
    h.rateKeys.push(key);
    return null;
  },
}));
vi.mock("@/lib/logger", () => ({ logger: { api: h.logApi, apiError: vi.fn(), warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/server/cost-cap", () => ({ checkAndConsumeBudget: async () => ({ allowed: true }), estimateTokens: () => 1 }));
vi.mock("@/lib/server/credits/entitlement", () => ({ kiSchalterBlockt: async () => null }));
vi.mock("@/lib/server/spielbuch/store", () => ({ ensureSpielbuch: async () => null }));
vi.mock("@/lib/server/scenario-store", async () => {
  const { getScenario } = await import("@/lib/simulation/scenarios");
  return { getScenarioForUser: async () => getScenario("sim-coaching-morgan") };
});
vi.mock("@/ai/genkit", () => ({ ai: { generate: vi.fn(), definePrompt: vi.fn() } }));
vi.mock("@/ai/flows/simulation-persona", () => ({ runPersonaTurn: (...a: unknown[]) => h.runPersonaTurn(...a) }));
vi.mock("@/ai/flows/simulation-regie", async (original) => ({
  ...(await original<typeof import("@/ai/flows/simulation-regie")>()),
  beobachteRegie: (...a: unknown[]) => h.beobachteRegie(...a),
}));
vi.mock("@/ai/flows/simulation-ende-pruefung", async (original) => ({
  ...(await original<typeof import("@/ai/flows/simulation-ende-pruefung")>()),
  pruefeEnde: (...a: unknown[]) => h.pruefeEnde(...a),
}));

import { POST } from "./route";

const SIM_ID = "sim-12345678";
const zug = (message: string) =>
  POST(new NextRequest("http://localhost/api/simulation/turn", { method: "POST", body: JSON.stringify({ simId: SIM_ID, message }), headers: { "content-type": "application/json" } }));
const lauf = () => db.lauf<SimulationDoc>();
const logZeile = (aktion: string) => h.logApi.mock.calls.find((c) => c[1] === aktion)?.[2] as Record<string, unknown> | undefined;
const ENDE = { grund: "Die Vereinbarung steht.", ergebnis: "ziel" as const };

beforeEach(() => {
  process.env.SIMULATION_ENABLED = "on";
  db.reset();
  h.rateKeys.length = 0;
  for (const m of [h.runPersonaTurn, h.beobachteRegie, h.pruefeEnde, h.logApi]) m.mockReset();
  h.runPersonaTurn.mockResolvedValue({ reply: "Ich höre.", ende: null });
  h.beobachteRegie.mockResolvedValue(null);
  h.pruefeEnde.mockResolvedValue({ erfuellt: true, fehlt: "" });
});

afterEach(() => {
  delete process.env.SIMULATION_ENABLED;
});

describe("Gesprächszug: Ende der Rolle und Torwächter (C2)", () => {
  it("normales Ende: wird gemeldet, gespeichert und protokolliert; danach nimmt der Lauf keinen Zug mehr an", async () => {
    db.seed();
    h.runPersonaTurn.mockResolvedValue({ reply: "Dann machen wir das so. Bis Freitag.", ende: ENDE });

    const res = await zug("Dann schicke ich Dir den Plan bis Freitag.");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.reply).toBe("Dann machen wir das so. Bis Freitag.");
    expect(json.ende).toEqual(ENDE);
    expect(h.pruefeEnde).toHaveBeenCalledTimes(1);

    expect(lauf().closedByPersona).toMatchObject(ENDE);
    expect(lauf().closedByPersona?.ungeprueft).toBeUndefined();
    expect(lauf().turns.map((t) => t.role)).toEqual(["persona", "user", "persona"]);
    // 30.11.2026: Das Protokoll sagt, DASS das Gespräch endete, nicht mit welchem Ergebnis.
    expect(logZeile("ok")).toMatchObject({ beendet: true });
    expect(logZeile("ok")).not.toHaveProperty("ende");
    expect(JSON.stringify(logZeile("ok"))).not.toContain("ziel");

    const danach = await zug("Noch etwas?");
    expect(danach.status).toBe(409);
    expect((await danach.json()).code).toBe("ENDED");
    expect(h.runPersonaTurn).toHaveBeenCalledTimes(1);
  });

  it("abgelehntes Ende: wird NICHT gemeldet und NICHT gespeichert; die Rolle antwortet neu und das Gespräch geht weiter", async () => {
    db.seed();
    h.runPersonaTurn
      .mockResolvedValueOnce({ reply: "Prima, dann sind wir durch. Tschüss!", ende: ENDE })
      // Auch die Wiederholung behauptet ein Ende: es darf trotzdem nicht durchgehen.
      .mockResolvedValueOnce({ reply: "Moment, bis wann genau bekomme ich den Plan?", ende: ENDE });
    h.pruefeEnde.mockResolvedValue({ erfuellt: false, fehlt: "ein Termin für den Delegationsplan" });

    const res = await zug("Wir sollten mehr delegieren.");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.reply).toBe("Moment, bis wann genau bekomme ich den Plan?");
    expect(json).not.toHaveProperty("ende");

    // Die Wiederholung bekam die Notiz, dass das Ende abgelehnt ist.
    expect(h.runPersonaTurn).toHaveBeenCalledTimes(2);
    expect(String(h.runPersonaTurn.mock.calls[1][0].regieNotiz)).toContain("Beende das Gespräch noch nicht");

    const doc = lauf();
    expect(doc.closedByPersona ?? null).toBeNull();
    expect(doc.turns[doc.turns.length - 1].text).toBe("Moment, bis wann genau bekomme ich den Plan?");
    expect(doc.turns.some((t) => t.text.includes("Tschüss"))).toBe(false);
    expect(doc.regie?.[doc.regie.length - 1]).toMatchObject({ fehlt: "ein Termin für den Delegationsplan", delivered: true });

    // Protokoll: kein Ende im „ok“, dafür die Ablehnung.
    expect(logZeile("ok")).not.toHaveProperty("ende");
    expect(logZeile("ok")).not.toHaveProperty("beendet");
    expect(logZeile("ende-abgelehnt")).toBeTruthy();
    // 30.11.2026: Der KI-Satz „was noch fehlt“ steht nicht im Protokoll, nur seine Länge.
    expect(logZeile("ende-abgelehnt")).not.toHaveProperty("fehlt");
    expect(typeof logZeile("ende-abgelehnt")?.fehltZeichen).toBe("number");

    // Das Gespräch ist offen: der nächste Zug läuft.
    h.runPersonaTurn.mockResolvedValue({ reply: "Gut, Freitag passt.", ende: null });
    expect((await zug("Bis Freitag, zwölf Uhr.")).status).toBe(200);
  });
});

describe("Gesprächszug: Zeitbox", () => {
  it("Zeit um: die Rolle verabschiedet sich, der Lauf wird geschlossen, weitere Züge → 409 TIME_UP", async () => {
    // Morgan: 15 Minuten. Der Lauf begann vor 20 Minuten.
    db.seed({ createdAt: new Date(Date.now() - 20 * 60_000).toISOString() });
    h.runPersonaTurn.mockResolvedValue({ reply: "Ich muss leider los. Bis bald.", ende: null });

    const res = await zug("Ein Punkt noch.");
    expect(res.status).toBe(200);
    expect((await res.json()).timeUp).toBe(true);
    expect(h.runPersonaTurn.mock.calls[0][0].timeSignal).toBe("farewell");
    expect(lauf().closedByTime).toBe(true);

    const danach = await zug("Hallo?");
    expect(danach.status).toBe(409);
    expect((await danach.json()).code).toBe("TIME_UP");
    expect(h.runPersonaTurn).toHaveBeenCalledTimes(1);
  });

  it("ab 80 Prozent der Zeit: einmal der Hinweis, das Gespräch bleibt offen", async () => {
    db.seed({ createdAt: new Date(Date.now() - 13 * 60_000).toISOString() });

    const res = await zug("Wie siehst Du das?");
    expect((await res.json()).timeUp).toBe(false);
    expect(h.runPersonaTurn.mock.calls[0][0].timeSignal).toBe("closing");
    expect(lauf().timeWarned).toBe(true);

    await zug("Und weiter?");
    expect(h.runPersonaTurn.mock.calls[1][0].timeSignal).toBeUndefined();
  });
});

describe("Gesprächszug: Coach-Pause hält die Uhr an (Paket 4, C13)", () => {
  it("abgeschlossene Pausen zählen nicht zur Zeitbox", async () => {
    // Morgan: 15 Minuten. Der Lauf begann vor 16 Minuten, davon waren 5 Minuten Pause: 11 Minuten Gespräch (73 %).
    db.seed({ createdAt: new Date(Date.now() - 16 * 60_000).toISOString(), pausedMs: 5 * 60_000 });

    const res = await zug("Wo waren wir?");
    expect((await res.json()).timeUp).toBe(false);
    expect(h.runPersonaTurn.mock.calls[0][0].timeSignal).toBeUndefined();
    expect(lauf().closedByTime).toBeUndefined();
    expect(lauf().timeWarned).toBeUndefined();
  });

  it("eine offen gebliebene Pause hält die Uhr an und endet mit dem eigenen Zug", async () => {
    // Vor 14 Minuten begonnen, seit 3 Minuten Pause: 11 Minuten Gespräch. Ohne Pause wäre der Hinweis fällig (93 %).
    db.seed({ createdAt: new Date(Date.now() - 14 * 60_000).toISOString(), pauseSince: new Date(Date.now() - 3 * 60_000).toISOString() });

    await zug("Ich bin wieder da.");
    expect(h.runPersonaTurn.mock.calls[0][0].timeSignal).toBeUndefined();
    const doc = lauf();
    expect(doc.pauseSince).toBeNull();
    expect(doc.pausedMs).toBeGreaterThanOrEqual(3 * 60_000 - 50);
    expect(doc.pausedMs).toBeLessThan(3 * 60_000 + 5_000);
  });

  it("der Deckel gilt auch hier: eine vergessene Pause hält höchstens 5 Minuten an", async () => {
    // Vor 40 Minuten begonnen, die Pause steht seit 39 Minuten offen: Die Zeit ist längst um.
    db.seed({ createdAt: new Date(Date.now() - 40 * 60_000).toISOString(), pauseSince: new Date(Date.now() - 39 * 60_000).toISOString() });
    h.runPersonaTurn.mockResolvedValue({ reply: "Ich muss leider los.", ende: null });

    const res = await zug("Hallo?");
    expect((await res.json()).timeUp).toBe(true);
    expect(h.runPersonaTurn.mock.calls[0][0].timeSignal).toBe("farewell");
    expect(lauf()).toMatchObject({ pausedMs: 5 * 60_000, pauseSince: null });
  });
});

describe("Gesprächszug: Zählpunkt „erstes Wort“ (Paket 4, S24)", () => {
  it("zählt den ersten eigenen Zug im Textweg genau einmal, ohne Nutzertext", async () => {
    db.seed();
    await zug("Guten Morgen, hast Du kurz Zeit?");
    await zug("Es geht um den Kunden.");
    const zeilen = h.logApi.mock.calls.filter((c) => c[0] === "/api/simulation/trichter");
    expect(zeilen).toEqual([["/api/simulation/trichter", "erstes_wort", { scenarioId: "sim-coaching-morgan", weg: "schreiben" }]]);
  });

  it("ein abgelehnter Zug zählt nicht", async () => {
    db.seed({ status: "finishing" });
    expect((await zug("Hallo?")).status).toBe(409);
    expect(h.logApi.mock.calls.some((c) => c[0] === "/api/simulation/trichter")).toBe(false);
  });
});

describe("Gesprächszug: sicher speichern (C3)", () => {
  it("hängt den Zug an den frischen Lauf an: eine Coach-Notiz, die während der Antwort entstand, bleibt erhalten", async () => {
    db.seed();
    h.runPersonaTurn.mockImplementation(async () => {
      db.fremderSchreiber((d) => {
        d.coachNotes = [{ question: "", answer: "Frag nach der Ursache.", ts: "t1" }];
      });
      return { reply: "Was meinst Du genau?", ende: null };
    });

    const res = await zug("Mir ist etwas aufgefallen.");
    expect(res.status).toBe(200);
    expect((await res.json()).turnCount).toBe(3);
    expect(lauf().coachNotes).toHaveLength(1);
    expect(lauf().turns.map((t) => t.text)).toEqual(["Hallo, Du wolltest mich sprechen?", "Mir ist etwas aufgefallen.", "Was meinst Du genau?"]);
  });

  it("wurde der Lauf während der Antwort ausgewertet, bleibt er fertig: nichts wird gespeichert, 409", async () => {
    db.seed();
    h.runPersonaTurn.mockImplementation(async () => {
      db.fremderSchreiber((d) => {
        d.status = "finished";
        d.feedbackJson = { summary: "Auswertung" };
      });
      return { reply: "Verstehe.", ende: null };
    });

    const res = await zug("Noch ein Gedanke.");
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("ALREADY_FINISHED");
    expect(lauf().status).toBe("finished");
    expect(lauf().feedbackJson).toEqual({ summary: "Auswertung" });
    expect(lauf().turns).toHaveLength(1);
  });

  it("ein abgebrochener Lauf wird nicht wieder aktiv", async () => {
    db.seed();
    h.runPersonaTurn.mockImplementation(async () => {
      db.fremderSchreiber((d) => {
        d.status = "aborted";
      });
      return { reply: "Verstehe.", ende: null };
    });

    expect((await zug("Hallo?")).status).toBe(409);
    expect(lauf().status).toBe("aborted");
    expect(lauf().turns).toHaveLength(1);
  });
});

describe("Gesprächszug: Regie-Beobachter (C14) und Begrenzung je Person (C5)", () => {
  it("fällt der Beobachter aus (Frist oder Fehler → null), geht die Antwort der Rolle trotzdem raus", async () => {
    db.seed();
    h.beobachteRegie.mockResolvedValue(null);

    const res = await zug("Wie geht es Dir mit der Arbeitslast?");
    expect(res.status).toBe(200);
    expect((await res.json()).reply).toBe("Ich höre.");
    expect(lauf().regie ?? []).toHaveLength(0);
  });

  it("gibt die offene Regie-Notiz an die Rolle und hakt sie am frischen Lauf ab; die neue Beobachtung kommt dazu", async () => {
    db.seed({ regie: [{ stufe: 1, erfuellt: ["Anerkennung"], eskaliert: false, notiz: "Du stehst jetzt auf Stufe 1.", turn: 2, ts: "t1" }] });
    h.beobachteRegie.mockResolvedValue({ stufe: 2, erfuellt: ["Anerkennung", "Nachfrage"], eskaliert: false, notiz: "Stufe 2.", turn: 2, ts: "t2" });

    await zug("Was würde Dir helfen?");
    expect(String(h.runPersonaTurn.mock.calls[0][0].regieNotiz)).toContain("Du stehst jetzt auf Stufe 1.");
    const regie = lauf().regie!;
    expect(regie).toHaveLength(2);
    expect(regie[0].delivered).toBe(true);
    expect(regie[1]).toMatchObject({ stufe: 2, notiz: "Stufe 2." });
    expect(regie[1].delivered).toBeUndefined();
  });

  it("begrenzt je angemeldeter Person, nicht je Adresse", async () => {
    db.seed();
    await zug("Hallo.");
    expect(h.rateKeys).toEqual(["sim-turn:u1"]);
  });
});

/**
 * 05.12.2026 (Nordskills Schritt 6, „Regie hörbarer“): Die Rolle erfährt je Beitrag ihre Öffnungsstufe, und ein
 * „Ziel“ der Rolle gilt erst ab Stufe 2 der Spielleitung. Messung vorher: Ein Gegenüber, das nur zurückfragte, kam
 * bis „Ziel erreicht“.
 */
describe("Gesprächszug: Stufe an die Rolle, Ziel erst ab Stufe 2", () => {
  const stand = (stufe: number, extra: Record<string, unknown> = {}) => ({ stufe, erfuellt: [], eskaliert: false, notiz: "", turn: 2, ts: "t1", ...extra });

  it("die Rolle bekommt die Stufe des letzten Stands, am Anfang 0; ohne Spielleitung keine", async () => {
    db.seed();
    await zug("Hallo.");
    expect(h.runPersonaTurn.mock.calls[0][0].stufe).toBe(0);

    db.reset();
    db.seed({ regie: [stand(2)] });
    await zug("Was würde Dir helfen?");
    expect(h.runPersonaTurn.mock.calls[1][0].stufe).toBe(2);

    process.env.COACH_REGIE = "off";
    db.reset();
    db.seed({ regie: [stand(2)] });
    await zug("Und jetzt?");
    expect(h.runPersonaTurn.mock.calls[2][0].stufe).toBeNull();
    delete process.env.COACH_REGIE;
  });

  it("Ziel auf Stufe 1: gilt nicht, ohne dass die Spielleitung gefragt wird; die Rolle nimmt die Zusage zurück", async () => {
    db.seed({ regie: [stand(0)] });
    h.beobachteRegie.mockResolvedValue(stand(1, { fehlt: "Erfahrung anerkennen." }));
    h.runPersonaTurn
      .mockResolvedValueOnce({ reply: "Gut, dann haben wir eine Abmachung.", ende: ENDE })
      .mockResolvedValueOnce({ reply: "Moment. So weit sind wir noch nicht.", ende: null });

    const json = await (await zug("Ich gebe Dir die Zusage.")).json();
    expect(json.reply).toBe("Moment. So weit sind wir noch nicht.");
    expect(json).not.toHaveProperty("ende");
    expect(h.pruefeEnde).not.toHaveBeenCalled();
    expect(String(h.runPersonaTurn.mock.calls[1][0].regieNotiz)).toContain("sag noch nicht zu: Deine Öffnungs-Bedingungen sind noch nicht erfüllt. Es fehlt: Erfahrung anerkennen.");
    expect(lauf().closedByPersona).toBeUndefined();
    expect(lauf().regie?.at(-1)?.notiz).toContain("Nimm die Zusage in der Sache zurück");
  });

  it("Ziel ab Stufe 2 und Enden anderer Art: die Spielleitung prüft wie bisher", async () => {
    db.seed({ regie: [stand(1)] });
    h.beobachteRegie.mockResolvedValue(stand(2));
    h.runPersonaTurn.mockResolvedValue({ reply: "Dann machen wir das so.", ende: ENDE });
    expect((await (await zug("Ich schicke Dir den Plan bis Freitag.")).json()).ende).toEqual(ENDE);
    expect(h.pruefeEnde).toHaveBeenCalledTimes(1);

    db.reset();
    db.seed({ regie: [stand(0)] });
    h.beobachteRegie.mockResolvedValue(stand(0));
    const abbruch = { grund: "Zweiter Vorwurf.", ergebnis: "abbruch" as const };
    h.runPersonaTurn.mockResolvedValue({ reply: "Dann lassen wir das.", ende: abbruch });
    expect((await (await zug("Du bist einfach faul.")).json()).ende).toEqual(abbruch);
    expect(h.pruefeEnde).toHaveBeenCalledTimes(2);
  });

  it("erster Vorfall: der Abbruch gilt nicht, die Rolle bekommt die Anweisung, eine Rücknahme möglich zu machen", async () => {
    db.seed({ regie: [stand(1)] });
    const abbruch = { grund: "Persönlicher Vorwurf.", ergebnis: "abbruch" as const };
    h.runPersonaTurn
      .mockResolvedValueOnce({ reply: "In diesem Ton rede ich nicht weiter. Guten Tag.", ende: abbruch })
      .mockResolvedValueOnce({ reply: "Das ging zu weit. Möchten Sie das so stehen lassen?", ende: null });
    h.pruefeEnde.mockResolvedValue({ erfuellt: false, fehlt: "", geprueft: true, ablehnung: "erster_vorfall" });

    const json = await (await zug("Sie sind doch nur gekränkt.")).json();
    expect(json.reply).toBe("Das ging zu weit. Möchten Sie das so stehen lassen?");
    expect(json).not.toHaveProperty("ende");
    expect(String(h.runPersonaTurn.mock.calls[1][0].regieNotiz)).toContain("Das war der erste Vorfall");
    expect(lauf().regie?.at(-1)?.notiz).toContain("gib deinem Gegenüber die Gelegenheit, es zurückzunehmen");
  });
});

describe("Gesprächszug: Abbruch im Beitrag der ersten Eskalation (05.12.2026)", () => {
  const stand = (extra: Record<string, unknown> = {}) => ({ stufe: 1, erfuellt: [], eskaliert: false, notiz: "", turn: 2, ts: "t1", ...extra });
  const abbruch = { grund: "Unterstellung.", ergebnis: "abbruch" as const };

  it("erste Eskalation des Gesprächs: der Abbruch gilt nicht, ohne dass die Spielleitung gefragt wird", async () => {
    db.seed({ regie: [stand()] });
    h.beobachteRegie.mockResolvedValue(stand({ stufe: 0, eskaliert: true, notiz: "Eskalation." }));
    h.runPersonaTurn
      .mockResolvedValueOnce({ reply: "Wir sind hier fertig. Guten Tag.", ende: abbruch })
      .mockResolvedValueOnce({ reply: "Das ging zu weit. Wollen Sie das so stehen lassen?", ende: null });

    const json = await (await zug("Sie sind doch nur gekränkt.")).json();
    expect(json.reply).toBe("Das ging zu weit. Wollen Sie das so stehen lassen?");
    expect(json).not.toHaveProperty("ende");
    expect(h.pruefeEnde).not.toHaveBeenCalled();
    expect(String(h.runPersonaTurn.mock.calls[1][0].regieNotiz)).toContain("Das war der erste Vorfall");
    expect(lauf().closedByPersona).toBeUndefined();
  });

  it("zweite Eskalation: die Spielleitung prüft wie bisher, und der Abbruch kann gelten", async () => {
    db.seed({ regie: [stand({ stufe: 0, eskaliert: true }), stand({ stufe: 0 })] });
    h.beobachteRegie.mockResolvedValue(stand({ stufe: 0, eskaliert: true, notiz: "Eskalation." }));
    h.runPersonaTurn.mockResolvedValue({ reply: "Dann beenden wir das hier.", ende: abbruch });
    expect((await (await zug("Sie blockieren doch nur.")).json()).ende).toEqual(abbruch);
    expect(h.pruefeEnde).toHaveBeenCalledTimes(1);
  });
});
