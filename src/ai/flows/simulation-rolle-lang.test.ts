import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/server/claude-vertex', () => ({ claudeStrom: vi.fn() }));

import { claudeStrom } from '@/lib/server/claude-vertex';
import { getScenario, publicLangrollen, publicScenario, publicScenarios, SIMULATION_SCENARIOS } from '@/lib/simulation/scenarios';
import { LANGROLLEN_KATALOG, LANGROLLEN_SCENARIOS } from '@/lib/simulation/scenarios-ac';
import { coachLangrolle } from '@/lib/simulation/flags';
import { szenarioFaktenText } from '@/lib/simulation/tatsachen';
import {
  HAERTE_VORSATZ,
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

describe('lange Rolle: die zwölf Übungen aus dem Set', () => {
  const set = LANGROLLEN_SCENARIOS.filter((s) => s.id.startsWith('sim-lang-'));
  const mit = (id: string) => set.find((s) => s.id === id)!;

  it('es sind zwölf, nur für Betreiber-Konten, 15 Minuten, mit eigener Kennung neben dem Katalog', () => {
    expect(set.map((s) => s.id)).toEqual(
      ['nolan', 'falk', 'roth', 'engel', 'stone', 'morgan', 'lang', 'weber', 'marten', 'hartmann', 'jansen', 'rieger'].map((k) => `sim-lang-${k}`)
    );
    // Der Katalog der Betreiber-Konten sind genau diese zwölf; die erste, lange Fassung von Dr. Nolan bleibt nur auffindbar.
    expect(LANGROLLEN_KATALOG).toEqual(set);
    expect(publicLangrollen().map((s) => s.id)).not.toContain('sim-ac-nolan');
    expect(getScenario('sim-ac-nolan')?.durationMin).toBe(30);
    expect(new Set(set.map((s) => s.title)).size).toBe(12);
    for (const s of set) {
      expect(s.nurBetreiber).toBe(true);
      expect(s.durationMin).toBe(15);
      expect(s.candidateBriefing.timeboxMin).toBe(15);
      expect(publicScenarios().some((p) => p.id === s.id)).toBe(false);
      expect(SIMULATION_SCENARIOS.some((p) => p.id === s.id)).toBe(false);
      expect(getScenario(s.id)?.id).toBe(s.id);
      // Das Bild kommt vom bisherigen Rollenspiel mit derselben Figur.
      expect(SIMULATION_SCENARIOS.some((p) => p.id === s.portraitVon)).toBe(true);
    }
  });

  it('halten die Obergrenzen des Skills: höchstens acht Sätze, Sätze 1.600, Härtegrad je 600, Rolle 12.000 Zeichen', () => {
    for (const s of set) {
      const r = s.rolleLang!;
      expect(r.verhalten.length).toBeLessThanOrEqual(8);
      expect(r.verhalten.join('\n').length).toBeLessThanOrEqual(1600);
      expect(r.rolle.length).toBeLessThanOrEqual(12000);
      expect(r.haerte!.mild!.length).toBeLessThanOrEqual(600);
      expect(r.haerte!.hart!.length).toBeLessThanOrEqual(600);
      expect(s.assessment.competencies.reduce((a, c) => a + (c.weight ?? 0), 0)).toBe(100);
      expect(s.candidateBriefing.goals.length).toBe(3);
      expect(s.candidateBriefing.incidents.length).toBe(3);
      expect(s.personaDna.openingLine.length).toBeGreaterThan(11);
      const ids = s.assessment.checkpoints.map((c) => c.id);
      expect(ids.length).toBeGreaterThanOrEqual(5);
      expect(new Set(ids).size).toBe(ids.length);
      // Der Richter bekommt Spielraum und Belege ganz (Grenze für lange Rollen: 5.000 Zeichen).
      const fakten = s.candidateBriefing.factSheet!.join(' ');
      expect(fakten.length).toBeLessThanOrEqual(5000);
      expect(szenarioFaktenText(s, 5000)).toContain(s.candidateBriefing.factSheet!.at(-1)!.slice(0, 40));
    }
  });

  it('die Kacheln des Faktenblatts zeigen nur Zahlen, die auch in Fallakte, Kurzkarte oder Belegen stehen (09.12.2026)', () => {
    // Zahl in eine Form bringen: Tausenderpunkte weg, Dezimalkomma als Punkt („12.000“ → „12000“, „6,9“ → „6.9“).
    const zahlen = (text: string) =>
      (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((z) => z.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    // Die Fallakten schreiben kleine Zahlen oft als Wort („sechs Wochen“); auf der Kachel darf dann die Ziffer stehen.
    const WORT: Record<string, string> = {
      ein: '1', eine: '1', einen: '1', einem: '1', einer: '1', zwei: '2', drei: '3', vier: '4', fünf: '5', sechs: '6', sieben: '7', acht: '8',
      neun: '9', zehn: '10', elf: '11', zwölf: '12', dreizehn: '13', vierzehn: '14', fünfzehn: '15', sechzehn: '16', achtzehn: '18',
      zwanzig: '20', dreißig: '30', vierzig: '40', fünfzig: '50', sechzig: '60', hundert: '100', anderthalb: '1.5', zweiten: '2', zweite: '2',
      ersten: '1', erste: '1', dritten: '3', dritte: '3',
    };
    for (const s of set) {
      const b = s.candidateBriefing;
      const text = [b.yourRole, b.relationship, ...b.incidents, ...b.goals, ...(b.langtext ?? []).flatMap((a) => a.absaetze), ...(b.factSheet ?? [])].join(' ');
      const sichtbar = new Set(zahlen(text));
      for (const w of text.toLowerCase().split(/[^a-zäöüß]+/)) if (WORT[w]) sichtbar.add(WORT[w]);
      expect(b.factVisuals!.length, s.id).toBeGreaterThanOrEqual(2);
      for (const v of b.factVisuals!) {
        const texte: string[] = [v.title, v.note ?? ''];
        if (v.kind === 'kpis') for (const it of v.items) texte.push(it.label, it.value, it.sub ?? '');
        else if (v.kind === 'trend') for (const p of v.points) texte.push(p.label, String(p.value));
        else for (const it of v.items) texte.push(it.label, String(it.value), String(v.max), String(v.min ?? ''));
        for (const z of zahlen(texte.join(' '))) expect(sichtbar.has(z), `${s.id}: ${z} in „${v.title}“`).toBe(true);
      }
      // Was die lernende Person zusagen darf, steht in der Fallakte, nicht auf dem Faktenblatt im Gespräch (Owner 09.12.).
      expect(JSON.stringify(b.factVisuals), s.id).not.toContain('Spielraum');
      expect(s.teaser, s.id).not.toContain('Neue Fassung');
    }
  });

  it('„Sanft“ und „Hart“ sind der eigene Absatz der Übung, nicht der allgemeine Satz', () => {
    for (const s of set) {
      const standard = baueRollenAnweisung(s);
      const hart = baueRollenAnweisung(s, { hardness: 'hart' });
      const mild = baueRollenAnweisung(s, { hardness: 'mild' });
      expect(standard).not.toContain(HAERTE_VORSATZ);
      expect(hart).toContain('- ' + HAERTE_VORSATZ + s.rolleLang!.haerte!.hart);
      expect(mild).toContain('- ' + HAERTE_VORSATZ + s.rolleLang!.haerte!.mild);
      expect(hart).not.toContain('besonders verschlossen');
      expect(hart.endsWith(ROLLE_SCHLUSS)).toBe(true);
      expect(hart.indexOf(HAERTE_VORSATZ)).toBeGreaterThan(hart.indexOf(s.rolleLang!.verhalten[s.rolleLang!.verhalten.length - 1]));
    }
  });

  it('die Rolle eröffnet mit dem Satz der Arbeitsfassung und kennt die Zahlen der Kurzkarte', () => {
    const stone = mit('sim-lang-stone');
    const weber = mit('sim-lang-weber');
    expect(stone.personaDna.openingLine).toBe('Guten Morgen. Sie wollten mich sprechen.');
    expect(weber.personaDna.openingLine).toBe('Guten Tag, schön, dass es klappt. Ich habe zwanzig Minuten. Womit wollen Sie anfangen?');
    for (const tatsache of ['Herr Fehr', 'Kronadicht', 'Herr Imhoff', 'zwölf Mitarbeiter', 'rund 20 Prozent']) {
      expect(stone.rolleLang!.rolle).toContain(tatsache);
    }
    for (const tatsache of ['12.000', '10.100', '1.900', '19.000 Euro', '6.800', 'Frau Sörensen', 'Herr Brückner', '11 Prozent']) {
      expect(weber.rolleLang!.rolle).toContain(tatsache);
    }
  });

  it('verlässt den Server nicht: Rolle, Härtegrade, Prüfpunkte und Verdecktes fehlen in der öffentlichen Fassung', () => {
    for (const s of set) {
      const pub = JSON.stringify(publicScenario(s));
      expect(pub).not.toContain('SO VERHÄLTST DU DICH');
      expect(pub).not.toContain(s.rolleLang!.haerte!.hart!.slice(0, 60));
      expect(pub).not.toContain(s.assessment.checkpoints[0].description.slice(0, 60));
      expect(pub).toContain('"sprechweg":"kette"');
    }
    // Was nur die Rolle weiß, steht nicht im Briefing.
    expect(JSON.stringify(publicScenario(mit('sim-lang-stone')))).not.toContain('20 Prozent');
    expect(JSON.stringify(publicScenario(mit('sim-lang-weber')))).not.toContain('140.000');
    expect(JSON.stringify(publicScenario(mit('sim-lang-weber')))).not.toContain('fünf auf drei');
  });

  it('nennt den Arbeitgeber nicht', () => {
    const alles = JSON.stringify(set);
    for (const verboten of ['Storch', 'Ciret', 'Profil M', 'Grey', 'Näther', 'Canadian Meat', 'Stark Foods', 'Stauch']) expect(alles).not.toContain(verboten);
  });

  it('der Richter bekommt den Spielraum und alle Belege, auch die letzten', () => {
    const stone = mit('sim-lang-stone');
    const weber = mit('sim-lang-weber');
    const fStone = szenarioFaktenText(stone, 5000);
    const fWeber = szenarioFaktenText(weber, 5000);
    expect(fStone).toContain('Zulage von bis zu 10 Prozent');
    expect(fStone).toContain('rund 15 Prozent unter Plan');
    expect(fWeber).toContain('innerhalb von zwei Wochen schriftlich');
    expect(fWeber).toContain('vorher 9 Prozent');
    expect(fWeber).toContain('Zwanzig Minuten kann ich einrichten');
    // Mit der üblichen Grenze fehlten bei Weber die letzten Belege.
    expect(szenarioFaktenText(weber)).not.toContain('Zwanzig Minuten kann ich einrichten');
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
