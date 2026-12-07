import { describe, expect, it } from 'vitest';
import { gehoerteStuecke } from '@/lib/kette-ton';
import { GEDULD_MS, VORAB_MS, endeArt, freigabeStand, geduldMs, istEcho, leseEreignisse, sendeWartezeitMs, unterbrichtDieRolle } from './kette-regeln';

describe('Sprechweg Kette: Redeende (Owner-Probe 07.12.2026)', () => {
  it('Fragen geben das Wort ab', () => {
    expect(endeArt('Wie ist denn da Ihre Sicht?')).toBe('frage');
    expect(geduldMs('Wie ist denn da Ihre Sicht?')).toBe(GEDULD_MS.frage);
    expect(sendeWartezeitMs('Wie ist denn da Ihre Sicht?')).toBe(VORAB_MS.frage);
  });

  it('erkennt die abgebrochenen Beiträge aus dem Gespräch mit Dr. Nolan, obwohl Azure einen Punkt setzt', () => {
    for (const offen of [
      'Und ich möchte das so, dass ja.',
      'Ja, nicht wie ich das möchte, sondern ich wollte gerne mit ihnen mal das Gespräch suchen, weil mir auch in unserer direkten Zusammenarbeit aufgefallen ist, dass sie.',
      'OK, ich hätte noch.',
      'Ja, das wenn es nicht das ist, was Sie meinen, dann.',
      'Ja, also.',
      'Die Fluktuation liegt bei',
      'Ich habe mir die Zahlen angesehen, weil.',
      'Also, ähm.',
    ]) {
      expect(endeArt(offen), offen).toBe('offen');
      expect(geduldMs(offen)).toBe(GEDULD_MS.offen);
    }
  });

  it('fertige Sätze bleiben fertig, auch mit Verbzusatz oder Pronomen am Ende', () => {
    for (const fertig of [
      'Danke, das weiß ich sehr zu schätzen.',
      'Ja.',
      'Ah. Korrekt. Danke Ihnen.',
      'Ich rufe Sie an.',
      'Das sehe ich auch so.',
      'Bis dann.',
      'Das ist genau das, was Sie meinen.',
      'Damit sie da auch Einfluss drauf nehmen können, wie wir das bestmöglich umsetzen.',
    ]) {
      expect(endeArt(fertig), fertig).toBe('fertig');
    }
  });

  it('wer angefangen hat, bekommt mehr Geduld als wer fertig ist', () => {
    expect(GEDULD_MS.offen).toBeGreaterThan(GEDULD_MS.fertig);
    expect(GEDULD_MS.fertig).toBeGreaterThan(GEDULD_MS.frage);
    expect(VORAB_MS.offen).toBeGreaterThan(VORAB_MS.fertig);
  });
});

describe('Sprechweg Kette: Freigabe einer vorab erzeugten Antwort', () => {
  const basis = { ab: 1000, tonDa: false, textDa: false, fertig: false, tonAus: false };
  it('während der Geduld hört die Rolle zu, auch wenn die Antwort schon da ist', () => {
    expect(freigabeStand({ ...basis, jetzt: 999, tonDa: true, textDa: true, fertig: true })).toBe('zuhoeren');
  });
  it('nach der Geduld spricht sie, sobald Ton da ist; ohne Ton überlegt sie noch', () => {
    expect(freigabeStand({ ...basis, jetzt: 1000 })).toBe('denkt');
    expect(freigabeStand({ ...basis, jetzt: 1000, textDa: true })).toBe('denkt');
    expect(freigabeStand({ ...basis, jetzt: 1000, tonDa: true })).toBe('frei');
    expect(freigabeStand({ ...basis, jetzt: 1000, fertig: true })).toBe('frei');
  });
  it('mit ausgeschaltetem Ton genügt der Text', () => {
    expect(freigabeStand({ ...basis, jetzt: 1000, tonAus: true, textDa: true })).toBe('frei');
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
