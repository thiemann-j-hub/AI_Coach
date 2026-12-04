import { describe, expect, it, vi } from 'vitest';

// Das Modell ist eine Attrappe: kein echter KI-Aufruf.
vi.mock('@/ai/genkit', () => ({ ai: { generate: vi.fn() } }));

import { getScenario } from '@/lib/simulation/scenarios';
import type { SimulationScenario } from '@/lib/simulation/types';
import { buildScenarioGeneratorPrompt, fertigerEntwurf, mitAngebotsRegel, musterBlock, musterRegeln } from './scenario-generator';

/**
 * Eigener Fall nach dem Muster eines Katalog-Rollenspiels (04.12.2026, Nordskills-Auswertung Schritt 2):
 * Gesprächsart und Methode kommen aus dem Muster, der Fall aus dem Auftrag; im Vertrieb dazu das eigene Angebot.
 */
describe('scenario-generator: eigener Fall nach Muster', () => {
  const marten = getScenario('sim-price-marten')!;
  const BRIEF = 'ANLASS: Ich verhandle mit der Einkaufsleiterin eines Maschinenbauers über unseren Wartungsvertrag. Sie sagt, ein Wettbewerber sei günstiger.';
  const ANGEBOT = 'Wartungsvertrag für Druckluftanlagen, 4.800 Euro im Jahr, Laufzeit 24 Monate.';
  const auftrag = { brief: BRIEF, id: 'ws-mein-ab12cd34', privat: true as const };

  it('ohne Muster und ohne Angebot bleibt der Prompt, wie er war', () => {
    expect(musterRegeln({})).toBe('');
    expect(musterBlock(undefined)).toBe('');
    const p = buildScenarioGeneratorPrompt(auftrag);
    expect(p).not.toContain('MUSTER (nur');
    expect(p).not.toContain('MEIN ANGEBOT');
  });

  it('das Muster gibt Gesprächsart, Methode und Haltung, aber keine Namen, Firmen oder Zahlen des Katalog-Falls', () => {
    const block = musterBlock(marten);
    expect(block).toContain('Gesprächsart: preisverhandlung');
    expect(block).toContain(`Methode: ${marten.candidateBriefing.methode!.name}`);
    for (const s of marten.candidateBriefing.methode!.schritte) expect(block).toContain(s);
    expect(block).toContain(marten.personaDna.personality.tone);
    for (const fremd of ['Marten', 'Mensano', 'GreenFjord', 'FeldGut', 'NorthBay', '9,80']) expect(block).not.toContain(fremd);
    const p = buildScenarioGeneratorPrompt({ ...auftrag, vorlage: marten });
    expect(p).toContain('16. MUSTER:');
    expect(p).toContain('conversationType "preisverhandlung"');
    expect(p).toContain('Übernimm KEINE Namen, Firmen, Produkte, Zahlen oder Vorfälle aus dem MUSTER');
    expect(p.indexOf('MUSTER (nur')).toBeLessThan(p.indexOf('\nBRIEF\n'));
  });

  it('das Angebot steht als Unterlage der Person im Prompt, mit der Regel für die Rolle', () => {
    const p = buildScenarioGeneratorPrompt({ ...auftrag, vorlage: marten, angebot: ANGEBOT });
    expect(p).toContain('17. ANGEBOT:');
    expect(p).toContain('MEIN ANGEBOT (Unterlagen der lernenden Person)');
    expect(p).toContain('4.800 Euro im Jahr');
    // Ohne Muster ist es Regel 16.
    expect(buildScenarioGeneratorPrompt({ ...auftrag, angebot: ANGEBOT })).toContain('16. ANGEBOT:');
  });

  it('im fertigen Entwurf gelten Gesprächsart und Methode wörtlich aus dem Muster', () => {
    // Das Modell liefert einen Entwurf mit anderer Gesprächsart und eigener Karte.
    const roh: SimulationScenario = { ...getScenario('sim-coaching-morgan')!, id: 'ws-egal', durationMin: 10, checkDurationMin: 8 };
    const s = fertigerEntwurf(roh, { ...auftrag, vorlage: marten });
    expect(s.id).toBe('ws-mein-ab12cd34');
    expect(s.conversationType).toBe('preisverhandlung');
    expect(s.candidateBriefing.methode).toEqual(marten.candidateBriefing.methode);
    // Ohne Muster bleibt, was der Entwurf mitbringt.
    expect(fertigerEntwurf(roh, auftrag).candidateBriefing.methode?.name).toBe('Coachen statt anweisen');
    // Muster in anderer Sprache: die Gesprächsart gilt, die Karte bleibt in der Sprache des Entwurfs.
    const stone = getScenario('sim-appraisal-stone')!;
    expect(fertigerEntwurf(roh, { ...auftrag, vorlage: stone }).candidateBriefing.methode?.name).toBe('Coachen statt anweisen');
  });

  it('mit Angebot stehen Wissensgrenze und Einwand der Rolle fest im Entwurf', () => {
    const roh: SimulationScenario = { ...getScenario('sim-coaching-morgan')!, id: 'ws-egal', durationMin: 10, checkDurationMin: 8 };
    const ohne = fertigerEntwurf(roh, { ...auftrag, vorlage: marten });
    const mit = fertigerEntwurf(roh, { ...auftrag, vorlage: marten, angebot: ANGEBOT });
    expect(mit.personaDna.knowledgeBounds).toHaveLength(ohne.personaDna.knowledgeBounds.length + 1);
    expect(mit.personaDna.knowledgeBounds.at(-1)).toContain('Kennt das Angebot nur aus dem, was im Gespräch gesagt wurde');
    expect(mit.personaDna.objectionPlaybook.at(-1)?.trigger).toContain('zu billig');
    // An den Grenzen des Schemas kommt nichts dazu.
    const voll = { ...roh.personaDna, knowledgeBounds: Array.from({ length: 8 }, (_, i) => `Grenze ${i}`), objectionPlaybook: Array.from({ length: 6 }, (_, i) => ({ trigger: `t${i}`, objection: `o${i}` })) };
    const r = mitAngebotsRegel(voll, 'de');
    expect(r.knowledgeBounds).toHaveLength(8);
    expect(r.objectionPlaybook).toHaveLength(6);
    expect(mitAngebotsRegel(roh.personaDna, 'en').objectionPlaybook.at(-1)?.objection).toContain('How does that number come about');
  });
});
