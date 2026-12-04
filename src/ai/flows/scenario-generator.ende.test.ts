import { beforeEach, describe, expect, it, vi } from 'vitest';

// Das Modell ist eine Attrappe: kein echter KI-Aufruf.
const modell = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock('@/ai/genkit', () => ({ ai: { generate: (...a: unknown[]) => modell.generate(...a) } }));

import { getScenario } from '@/lib/simulation/scenarios';
import { buildEndbedingungenPrompt, generateScenarioDraft, gerichteteEndbedingungen } from './scenario-generator';

/**
 * 04.12.2026: Fehlen einem Entwurf die Endbedingungen der Rolle, holt ein kurzer Aufruf nur sie nach. Ohne sie beendet
 * die Rolle das Gespräch nie selbst, und „bestanden durch Ziel“ ist nicht möglich.
 */
describe('scenario-generator: Endbedingungen nachholen', () => {
  const morgan = getScenario('sim-coaching-morgan')!;
  const { endbedingungen: _weg, ...dnaOhne } = morgan.personaDna;
  void _weg;
  const ohne = { ...morgan, id: 'ws-egal', personaDna: dnaOhne };
  const auftrag = { brief: 'Eine Teamleiterin muss ihrem besten Mitarbeiter sagen, dass er die Beförderung nicht bekommt, und will ihn trotzdem halten.', id: 'ws-befoerderung-abc123' };
  const DREI = [
    'Der Delegationsplan steht mit Aufgaben und Termin, und du hast zugestimmt.',
    'Dein Gegenüber verabschiedet sich oder vertagt das Gespräch.',
    'Nach zwei Vorwürfen ohne Beispiel beendest du das Gespräch höflich.',
  ];

  beforeEach(() => modell.generate.mockReset());

  it('der Auftrag nennt Ziele, Schlüsselmomente und die drei Arten von Enden', () => {
    const p = buildEndbedingungenPrompt(ohne);
    expect(p).toContain(`ENDBEDINGUNGEN der Rolle ${morgan.personaDna.name}`);
    expect(p).toContain(morgan.candidateBriefing.goals[2]);
    expect(p).toContain(morgan.assessment.checkpoints[0].description);
    expect(p).toContain('JSON-Array mit 3 Texten');
  });

  it('richtet die Antwort: zwei bis vier Texte, sonst nichts', () => {
    expect(gerichteteEndbedingungen(DREI)).toEqual(DREI);
    expect(gerichteteEndbedingungen([...DREI, DREI[0], DREI[1]])).toHaveLength(4);
    expect(gerichteteEndbedingungen([DREI[0], '', 7])).toBeNull();
    expect(gerichteteEndbedingungen({ a: 1 })).toBeNull();
  });

  it('fehlen sie im Entwurf, kommt ein kurzer zweiter Aufruf dazu; mit ihnen bleibt es bei einem', async () => {
    modell.generate.mockResolvedValueOnce({ text: JSON.stringify(ohne) }).mockResolvedValueOnce({ text: JSON.stringify(DREI) });
    const s = await generateScenarioDraft(auftrag);
    expect(s.personaDna.endbedingungen).toEqual(DREI);
    expect(modell.generate).toHaveBeenCalledTimes(2);
    expect((modell.generate.mock.calls[1][0] as { prompt: string }).prompt).toContain('ENDBEDINGUNGEN der Rolle');

    modell.generate.mockReset();
    modell.generate.mockResolvedValue({ text: JSON.stringify({ ...morgan, id: 'ws-egal' }) });
    expect((await generateScenarioDraft(auftrag)).personaDna.endbedingungen).toEqual(morgan.personaDna.endbedingungen);
    expect(modell.generate).toHaveBeenCalledTimes(1);
  });

  it('scheitert der kurze Aufruf, bleibt der Entwurf ohne Endbedingungen (kein Fehler)', async () => {
    modell.generate.mockResolvedValueOnce({ text: JSON.stringify(ohne) }).mockResolvedValueOnce({ text: 'kein JSON' });
    const s = await generateScenarioDraft(auftrag);
    expect(s.id).toBe('ws-befoerderung-abc123');
    expect(s.personaDna.endbedingungen).toBeUndefined();
    // Englische Antwort zu einem deutschen Szenario: verworfen.
    modell.generate.mockReset();
    modell.generate.mockResolvedValueOnce({ text: JSON.stringify(ohne) }).mockResolvedValueOnce({ text: JSON.stringify(['The plan is agreed and you have said yes to it.', 'The other person says goodbye or wants to postpone the talk.']) });
    expect((await generateScenarioDraft(auftrag)).personaDna.endbedingungen).toBeUndefined();
  });
});
