import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/claude-vertex', () => ({ claudeStrom: vi.fn() }));

import { claudeStrom } from '@/lib/server/claude-vertex';
import { getScenario, publicScenario, publicScenarios, SIMULATION_SCENARIOS } from '@/lib/simulation/scenarios';
import { LANGROLLEN_SCENARIOS } from '@/lib/simulation/scenarios-ac';
import { coachLangrolle } from '@/lib/simulation/flags';
import {
  ROLLE_RAHMEN,
  ROLLE_SCHLUSS,
  SatzTeiler,
  baueRollenAnweisung,
  ersteSaetze,
  hatLangeRolle,
  rolleLangAntwort,
  rolleNachrichten,
  sprechbar,
  zeitRegie,
} from './simulation-rolle-lang';

const nolan = LANGROLLEN_SCENARIOS[0];

describe('lange Rolle: Anweisung', () => {
  it('hat fünf Teile in fester Reihenfolge, der Längensatz steht ganz am Ende', () => {
    const a = baueRollenAnweisung(nolan);
    expect(a.startsWith(ROLLE_RAHMEN[0])).toBe(true);
    expect(a.endsWith(ROLLE_SCHLUSS)).toBe(true);
    const iAnsprache = a.indexOf(nolan.rolleLang!.ansprache);
    const iRolle = a.indexOf('WORUM ES IN DIESEM GESPRÄCH GEHT');
    const iVerhalten = a.indexOf('SO VERHÄLTST DU DICH');
    expect(iAnsprache).toBeGreaterThan(0);
    expect(iRolle).toBeGreaterThan(iAnsprache);
    expect(iVerhalten).toBeGreaterThan(iRolle);
    expect(a.indexOf(ROLLE_SCHLUSS)).toBeGreaterThan(iVerhalten);
  });

  it('Härte und Sprache sind je eine Zeile im Verhaltensteil', () => {
    const standard = baueRollenAnweisung(nolan);
    const hart = baueRollenAnweisung(nolan, { hardness: 'hart', convoLocale: 'en' });
    expect(hart.length).toBeGreaterThan(standard.length);
    expect(hart).toContain('besonders verschlossen');
    expect(hart).toContain('durchgehend Englisch');
    expect(hart.endsWith(ROLLE_SCHLUSS)).toBe(true);
  });

  it('wirft ohne lange Rolle', () => {
    const ohne = SIMULATION_SCENARIOS[0];
    expect(hatLangeRolle(ohne)).toBe(false);
    expect(() => baueRollenAnweisung(ohne)).toThrow();
  });
});

describe('lange Rolle: das Rollenspiel Nolan', () => {
  it('hat höchstens acht Verhaltenssätze und begrenzte Zusätze (Blueprint Nachtrag 2)', () => {
    expect(nolan.rolleLang!.verhalten.length).toBeLessThanOrEqual(8);
    const zusaetze = ROLLE_RAHMEN.join('\n').length + nolan.rolleLang!.verhalten.join('\n').length + ROLLE_SCHLUSS.length;
    expect(zusaetze).toBeLessThanOrEqual(3000);
  });

  it('nennt den Arbeitgeber und die Namen der Vorlage nicht', () => {
    const alles = JSON.stringify(nolan);
    for (const verboten of ['Storch', 'Ciret', 'Grey', 'Näther', 'Canadian Meat', 'Stark Foods', 'Stauch', 'Toronto Technology', 'Thunder Bay', 'Profil M']) {
      expect(alles).not.toContain(verboten);
    }
  });

  it('die Rolle kennt die Tatsachen, die die lernende Person aus dem Briefing zitieren kann', () => {
    const rolle = nolan.rolleLang!.rolle;
    for (const tatsache of ['Fragt nicht mich, fragt den Vorstand', 'Kaffeekränzchen', 'Internet-Plattform', '7 Millionen CAD', '2,3 Prozent', 'Ontario Systems', '1,4']) {
      expect(rolle).toContain(tatsache);
    }
  });

  it('verlässt den Server nicht: die öffentliche Fassung hat weder Rolle noch DNA, aber den Sprechweg', () => {
    const pub = publicScenario(nolan) as unknown as Record<string, unknown>;
    expect(pub.rolleLang).toBeUndefined();
    expect(pub.personaDna).toBeUndefined();
    expect(pub.sprechweg).toBe('kette');
    expect(JSON.stringify(pub)).not.toContain('SO VERHÄLTST DU DICH');
    expect(JSON.stringify(pub)).not.toContain('eingestehst');
  });

  it('steht nicht im allgemeinen Katalog, ist über die Id aber auffindbar', () => {
    expect(publicScenarios().some((s) => s.id === nolan.id)).toBe(false);
    expect(getScenario(nolan.id)?.id).toBe(nolan.id);
  });

  it('ist ohne Schalter nur für Betreiber-Konten da', () => {
    expect(coachLangrolle(true, {})).toBe(true);
    expect(coachLangrolle(false, {})).toBe(false);
    expect(coachLangrolle(false, { COACH_LANGROLLE: 'on' })).toBe(true);
    expect(coachLangrolle(true, { COACH_LANGROLLE: 'off' })).toBe(false);
  });

  it('das ausführliche Briefing steht in der öffentlichen Fassung', () => {
    const lang = nolan.candidateBriefing.langtext ?? [];
    expect(lang.length).toBeGreaterThanOrEqual(8);
    expect(lang.map((a) => a.absaetze.join(' ')).join(' ')).toContain('Aus heutiger Sicht schon');
  });
});

describe('lange Rolle: Verlauf als Wechselrede', () => {
  const ts = '2026-12-06T10:00:00.000Z';
  it('beginnt mit einer Nachricht der Person und wechselt ab', () => {
    const m = rolleNachrichten(
      [
        { role: 'persona', text: 'Guten Tag.', ts },
        { role: 'user', text: 'Danke, dass Sie da sind.', ts },
        { role: 'user', text: 'Wie geht es Ihnen?', ts },
        { role: 'persona', text: 'Es geht.', ts },
      ],
      'Können Sie das genauer sagen?'
    );
    expect(m.map((x) => x.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user']);
    expect(m[2].content).toBe('Danke, dass Sie da sind.\nWie geht es Ihnen?');
    expect(m[4].content).toBe('Können Sie das genauer sagen?');
  });

  it('hängt die Regie nur an den neuen Beitrag', () => {
    const m = rolleNachrichten([{ role: 'persona', text: 'Guten Tag.', ts }], 'Hallo.', zeitRegie('farewell'));
    expect(m[m.length - 1].content).toContain('Hallo.');
    expect(m[m.length - 1].content).toContain('Die Zeit ist um');
    expect(zeitRegie('closing')).toContain('Die Zeit wird knapp');
  });
});

describe('lange Rolle: Sätze aus dem Textstrom', () => {
  it('liefert Sätze, sobald sie fertig sind', () => {
    const t = new SatzTeiler();
    expect(t.schieb('Nein, das stimmt so ')).toEqual([]);
    expect(t.schieb('nicht. Genehmigt waren zwölf, ')).toEqual(['Nein, das stimmt so nicht.']);
    expect(t.schieb('dann acht. Und')).toEqual(['Genehmigt waren zwölf, dann acht.']);
    expect(t.rest()).toBe('Und');
  });

  it('trennt nicht nach Titeln, Zahlen und winzigen Stücken', () => {
    const t = new SatzTeiler();
    const s = t.schieb('Das hat Herr Dr. Nolan am 3. Mai gesagt. Gut. Dann machen wir das so. ');
    expect(s).toEqual(['Das hat Herr Dr. Nolan am 3. Mai gesagt.', 'Gut. Dann machen wir das so.']);
  });

  it('ersteSaetze kürzt auf das Gehörte', () => {
    const text = 'Erster Satz hier. Zweiter Satz hier. Dritter Satz hier.';
    expect(ersteSaetze(text, 2)).toBe('Erster Satz hier. Zweiter Satz hier.');
    expect(ersteSaetze(text, 0)).toBe('');
    expect(ersteSaetze(text, 9)).toBe(text);
  });

  it('sprechbar entfernt Regie und Zeilenumbrüche', () => {
    expect(sprechbar('*seufzt* Gut.\nDann   eben so.')).toBe('Gut. Dann eben so.');
  });
});

describe('lange Rolle: Antwort', () => {
  it('meldet jeden Satz und gibt die ganze Antwort zurück', async () => {
    vi.mocked(claudeStrom).mockImplementationOnce(async (p) => {
      for (const stueck of ['Nein, so war es ', 'nicht. Genehmigt waren ', 'zwölf Stellen.']) p.onText?.(stueck);
      return { text: 'Nein, so war es nicht. Genehmigt waren zwölf Stellen.', ersterTextMs: 700, ms: 1500, stop: 'end_turn', tokens: {}, model: p.model, region: 'eu' };
    });
    const saetze: string[] = [];
    const r = await rolleLangAntwort({
      scenario: nolan,
      turns: [{ role: 'persona', text: nolan.personaDna.openingLine, ts: '2026-12-06T10:00:00.000Z' }],
      userMessage: 'Ihnen waren zehn Stellen zugesagt, richtig?',
      onSatz: (s) => saetze.push(s),
    });
    expect(saetze).toEqual(['Nein, so war es nicht.', 'Genehmigt waren zwölf Stellen.']);
    expect(r.reply).toBe('Nein, so war es nicht. Genehmigt waren zwölf Stellen.');
    const aufruf = vi.mocked(claudeStrom).mock.calls[0][0];
    expect(aufruf.model).toBe('claude-sonnet-5-5');
    expect(aufruf.system.endsWith(ROLLE_SCHLUSS)).toBe(true);
    expect(aufruf.messages[0].role).toBe('user');
    expect(aufruf.messages[aufruf.messages.length - 1].content).toBe('Ihnen waren zehn Stellen zugesagt, richtig?');
  });

  it('wirft bei leerer Antwort', async () => {
    vi.mocked(claudeStrom).mockResolvedValueOnce({ text: '', ersterTextMs: null, ms: 10, stop: 'refusal', tokens: {}, model: 'x', region: 'eu' });
    await expect(rolleLangAntwort({ scenario: nolan, turns: [], userMessage: 'Hallo.' })).rejects.toThrow();
  });
});
