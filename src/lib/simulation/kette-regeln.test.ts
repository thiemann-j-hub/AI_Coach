import { describe, expect, it } from 'vitest';
import { gehoerteStuecke } from '@/lib/kette-ton';
import { WARTE_FERTIG_MS, WARTE_OFFEN_MS, istEcho, leseEreignisse, satzFertig, unterbrichtDieRolle, wartezeitMs } from './kette-regeln';

describe('Sprechweg Kette: Geduld', () => {
  it('ein fertiger Satz geht nach kurzer Wartezeit weiter', () => {
    expect(satzFertig('Wie geht es Ihnen im Moment mit Ihrer Arbeit?')).toBe(true);
    expect(wartezeitMs('Wie geht es Ihnen im Moment mit Ihrer Arbeit?')).toBe(WARTE_FERTIG_MS);
  });
  it('ein angefangener Satz wartet länger', () => {
    for (const offen of ['Ich wollte mit Ihnen über die Zahlen sprechen und', 'Also, ähm.', 'Ja.', 'Ich habe mir die Zahlen angesehen, weil.', 'Die Fluktuation liegt bei']) {
      expect(satzFertig(offen)).toBe(false);
      expect(wartezeitMs(offen)).toBe(WARTE_OFFEN_MS);
    }
  });
});

describe('Sprechweg Kette: Echo der Rolle', () => {
  const rolle = 'Nein, das stimmt so nicht. Genehmigt waren zwölf Stellen, dann wurden daraus acht.';
  it('erkennt den Lautsprecher', () => {
    expect(istEcho('genehmigt waren zwölf Stellen', rolle)).toBe(true);
    expect(istEcho('das stimmt', rolle)).toBe(true);
    expect(istEcho('', rolle)).toBe(true);
  });
  it('lässt eigene Beiträge durch', () => {
    expect(istEcho('Moment, darf ich kurz etwas dazu sagen', rolle)).toBe(false);
    expect(istEcho('Moment bitte', '')).toBe(false);
  });
  it('ein einzelnes Wort unterbricht die Rolle nicht', () => {
    expect(unterbrichtDieRolle('ja', rolle)).toBe(false);
    expect(unterbrichtDieRolle('Moment, darf ich', rolle)).toBe(true);
    expect(unterbrichtDieRolle('genehmigt waren zwölf', rolle)).toBe(false);
  });
});

describe('Sprechweg Kette: Ereignisse', () => {
  it('liest ganze Ereignisse und lässt den Rest stehen', () => {
    const a = 'data: {"t":"satz","i":0,"text":"Guten Tag."}\n\ndata: {"t":"ton","i":0,"b6';
    const r1 = leseEreignisse(a);
    expect(r1.ereignisse).toEqual([{ t: 'satz', i: 0, text: 'Guten Tag.' }]);
    const r2 = leseEreignisse(r1.rest + '4":"QUJD"}\n\ndata: {"t":"fertig","reply":"Guten Tag.","turnCount":3,"userTurnsLeft":88,"timeUp":false}\n\n');
    expect(r2.ereignisse.map((e) => e.t)).toEqual(['ton', 'fertig']);
    expect(r2.rest).toBe('');
  });
});

describe('Sprechweg Kette: was zu hören war', () => {
  it('zählt Stücke in Folge, die zu mehr als der Hälfte gespielt sind', () => {
    const stuecke = [
      { start: 0, dauer: 2 },
      { start: 2, dauer: 2 },
      { start: 4, dauer: 2 },
    ];
    expect(gehoerteStuecke(stuecke, 0.5)).toBe(0);
    expect(gehoerteStuecke(stuecke, 2.5)).toBe(1);
    expect(gehoerteStuecke(stuecke, 3.4)).toBe(2);
    expect(gehoerteStuecke(stuecke, 99)).toBe(3);
    expect(gehoerteStuecke([], 5)).toBe(0);
  });
});
