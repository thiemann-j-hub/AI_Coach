import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GEDULD_MS } from './kette-regeln';
import { KettenSteuerung, type KettenZug } from './kette-steuerung';

/**
 * 07.12.2026, Owner-Probe mit Dr. Nolan: Die Rolle fiel ins Wort, wenn er mitten im Satz überlegte. Geprüft wird die
 * Gesprächsführung des Sprechwegs „Kette“ ohne Browser: Antworten entstehen vorab, werden aber erst nach der Geduld
 * hörbar; wer weiterspricht, verwirft sie ungehört; wer der hörbaren Rolle ins Wort fällt, bringt sie zum Schweigen;
 * ein Zug überholt nie den vorigen.
 */

function strom() {
  let c!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(ctrl) {
      c = ctrl;
    },
  });
  const enc = new TextEncoder();
  const sende = (o: Record<string, unknown>) => c.enqueue(enc.encode(`data: ${JSON.stringify(o)}\n\n`));
  return {
    res: new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
    satz: (i: number, text: string) => sende({ t: 'satz', i, text }),
    ton: (i: number) => sende({ t: 'ton', i, b64: btoa('mp3-' + i) }),
    fertig: (reply: string, timeUp = false) => {
      sende({ t: 'fertig', reply, turnCount: 3, userTurnsLeft: 80, timeUp });
      c.close();
    },
  };
}

function aufbau() {
  const stroeme: Array<ReturnType<typeof strom>> = [];
  const anfragen: Array<Record<string, unknown>> = [];
  let laeuft = false;
  let gehoert = 0;
  const ton = {
    spiele: vi.fn(() => {
      laeuft = true;
    }),
    stopp: vi.fn(() => {
      laeuft = false;
      return gehoert;
    }),
    laeuft: () => laeuft,
  };
  const zuege: KettenZug[] = [];
  const zeitUm = vi.fn();
  const s = new KettenSteuerung({
    sprechzug: vi.fn(async (body: Record<string, unknown>) => {
      anfragen.push(body);
      const st = strom();
      stroeme.push(st);
      return st.res;
    }),
    ton,
    jetzt: () => Date.now(),
    melde: { du: vi.fn(), rolle: vi.fn(), denkt: vi.fn(), zug: (z) => zuege.push(z), zeitUm, fehler: vi.fn(), apiFehler: vi.fn() },
    texte: () => ({ genericError: 'Fehler' }),
  });
  s.starte('sim-12345678');
  /** Die Stimme ist zu Ende gespielt. */
  const tonZuEnde = () => {
    laeuft = false;
    s.tonVerstummt();
    s.tonLeer();
  };
  return { s, ton, zuege, anfragen, stroeme, zeitUm, tonZuEnde, setzeGehoert: (n: number) => (gehoert = n) };
}

const warte = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('Kette: Antworten entstehen vorab und werden erst nach der Geduld hörbar', () => {
  it('nach einer Frage spricht die Rolle, sobald ihre Antwort da ist', async () => {
    const t = aufbau();
    t.s.aufZwischen('Wie geht es');
    await warte(400);
    t.s.aufText('Wie geht es Ihnen?');
    await warte(300);
    expect(t.anfragen).toHaveLength(1);
    expect(t.anfragen[0].message).toBe('Wie geht es Ihnen?');
    expect(t.zuege[0]).toMatchObject({ user: 'Wie geht es Ihnen?' });
    await warte(1000);
    t.stroeme[0].satz(0, 'Nicht besonders gut.');
    t.stroeme[0].ton(0);
    await warte(0);
    expect(t.ton.spiele).toHaveBeenCalledTimes(1);
    t.stroeme[0].fertig('Nicht besonders gut.');
    await warte(0);
    expect(t.zuege).toHaveLength(1);
    t.tonZuEnde();
    expect(t.zuege[1]).toMatchObject({ persona: 'Nicht besonders gut.' });
  });

  it('nach einem angefangenen Satz wartet die Rolle viel länger, auch wenn ihre Antwort schon da ist', async () => {
    const t = aufbau();
    const ende = Date.now() - 600;
    t.s.aufText('OK, ich hätte noch.');
    await warte(1500);
    expect(t.anfragen).toHaveLength(1);
    await warte(500);
    t.stroeme[0].satz(0, 'Was denn noch?');
    t.stroeme[0].ton(0);
    await warte(0);
    expect(t.ton.spiele).not.toHaveBeenCalled();
    await warte(ende + GEDULD_MS.offen - Date.now() - 50);
    expect(t.ton.spiele).not.toHaveBeenCalled();
    await warte(100);
    expect(t.ton.spiele).toHaveBeenCalledTimes(1);
  });
});

describe('Kette: Wer weiterspricht, wird nicht unterbrochen (Owner-Probe 07.12.2026)', () => {
  it('die vorab erzeugte Antwort wird ungehört verworfen; beide Teile gehen zusammen an die Rolle', async () => {
    const t = aufbau();
    t.s.aufZwischen('Ich wollte mit Ihnen');
    await warte(1000);
    t.s.aufText('Ich wollte mit Ihnen über die Zahlen sprechen.');
    await warte(500);
    expect(t.anfragen).toHaveLength(1);
    // Die Antwort ist da, aber die Geduld (zwei Sekunden nach dem letzten Wort) läuft noch.
    await warte(800);
    t.stroeme[0].satz(0, 'Gern, worum geht es?');
    t.stroeme[0].ton(0);
    await warte(50);
    expect(t.ton.spiele).not.toHaveBeenCalled();
    // Er spricht weiter: Die Antwort ist überholt.
    t.s.aufZwischen('Und zwar');
    await warte(3000);
    expect(t.ton.spiele).not.toHaveBeenCalled();
    t.s.aufText('Und zwar über die Fluktuation.');
    await warte(500);
    // Der zweite Zug wartet, bis der erste auf dem Server gespeichert ist.
    expect(t.anfragen).toHaveLength(1);
    t.stroeme[0].fertig('Gern, worum geht es?');
    await warte(0);
    expect(t.anfragen).toHaveLength(2);
    expect(t.anfragen[1]).toMatchObject({ message: 'Und zwar über die Fluktuation.', gehoertSaetze: 0 });
    // Die verworfene Antwort steht nicht im Verlauf und wird auch später nicht hörbar.
    await warte(5000);
    expect(t.zuege.filter((z) => z.persona)).toHaveLength(0);
    expect(t.ton.spiele).not.toHaveBeenCalled();
    expect(t.zuege.map((z) => z.user).filter(Boolean)).toEqual(['Ich wollte mit Ihnen über die Zahlen sprechen.', 'Und zwar über die Fluktuation.']);
  });
});

describe('Kette: Ins-Wort-Fallen, Echo und Rückmeldelaute', () => {
  async function rolleSprichtZweiSaetze(t: ReturnType<typeof aufbau>) {
    t.s.aufText('Was sagen Sie dazu?');
    await warte(300);
    await warte(1200);
    t.stroeme[0].satz(0, 'Erstens.');
    t.stroeme[0].satz(1, 'Zweitens kommt noch etwas Wichtiges.');
    t.stroeme[0].ton(0);
    t.stroeme[0].ton(1);
    t.stroeme[0].fertig('Erstens. Zweitens kommt noch etwas Wichtiges.');
    await warte(0);
    expect(t.ton.spiele).toHaveBeenCalledTimes(2);
  }

  it('wer der hörbaren Rolle ins Wort fällt, bringt sie zum Schweigen; der Verlauf hält nur das Gehörte', async () => {
    const t = aufbau();
    await rolleSprichtZweiSaetze(t);
    t.setzeGehoert(1);
    t.s.aufZwischen('Moment mal bitte');
    expect(t.ton.stopp).toHaveBeenCalled();
    expect(t.zuege.find((z) => z.persona)).toMatchObject({ persona: 'Erstens. …' });
    t.s.aufText('Moment mal bitte, das stimmt so nicht.');
    await warte(500);
    expect(t.anfragen[1]).toMatchObject({ message: 'Moment mal bitte, das stimmt so nicht.', gehoertSaetze: 1 });
  });

  it('ein einzelnes „ja“ und das Echo der eigenen Stimme unterbrechen nicht und werden kein Beitrag', async () => {
    const t = aufbau();
    await rolleSprichtZweiSaetze(t);
    t.s.aufZwischen('ja');
    t.s.aufZwischen('Erstens');
    t.s.aufText('kommt noch etwas');
    await warte(5000);
    expect(t.ton.stopp).not.toHaveBeenCalled();
    expect(t.anfragen).toHaveLength(1);
  });
});

describe('Kette: Eröffnung und Zeitende', () => {
  it('die Eröffnung bleibt still, wenn die Person schon spricht', async () => {
    const t = aufbau();
    expect(t.s.darfEroeffnen()).toBe(true);
    t.s.aufZwischen('Guten Tag');
    expect(t.s.darfEroeffnen()).toBe(false);
  });

  it('nach dem hörbaren Abschied ist das Gespräch zu', async () => {
    const t = aufbau();
    t.s.aufText('Noch eine letzte Frage?');
    await warte(1500);
    t.stroeme[0].satz(0, 'Ich muss jetzt leider los.');
    t.stroeme[0].ton(0);
    t.stroeme[0].fertig('Ich muss jetzt leider los.', true);
    await warte(0);
    t.tonZuEnde();
    expect(t.zeitUm).toHaveBeenCalledTimes(1);
    t.s.aufText('Hallo?');
    await warte(3000);
    expect(t.anfragen).toHaveLength(1);
  });
});
