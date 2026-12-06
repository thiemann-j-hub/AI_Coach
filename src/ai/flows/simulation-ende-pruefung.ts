import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { logger } from '@/lib/logger';
import { sanitizeForPrompt } from '@/lib/prompt-guard';
import type { SimulationScenario, SimulationTurn } from '@/lib/simulation/types';
import { TimeoutError, withTimeout } from '@/lib/with-timeout';

/**
 * Rolle als Torwächter (Owner-GO 01.11.2026, Bewertung 2.0): Will die Rolle das Gespräch beenden, prüft die
 * Spielleitung in wenigen Sekunden gegen die Endbedingungen der DNA, ob die genannte Bedingung wirklich erfüllt
 * ist. Nicht erfüllt heißt: das Gespräch geht weiter, und die Rolle sagt, was noch fehlt. Befund 01.11.: Katja
 * Brenner beendete mit „Testphase vereinbart“, obwohl ihre Bedingung Umfang, Kosten, Erfolgskriterien und Termin
 * verlangte. Fehler oder Zeitüberschreitung → Ende wird angenommen (fail-open, nie ein hängendes Gespräch).
 *   COACH_ENDE_PRUEFUNG = on (Standard) | off
 */
export const EndePruefungSchema = z.object({
  erfuellt: z.boolean().describe('true nur, wenn die von der Rolle genannte Endbedingung im Verlauf nachweisbar vollständig erfüllt ist.'),
  fehlt: z.string().max(240).describe('Wenn nicht erfüllt: in einem Satz, was zur Endbedingung noch fehlt (aus Sicht der Rolle, ohne Bewertung der Person). Sonst leer.'),
  art: z
    .enum(['erfuellt', 'unvollstaendig', 'nicht_selbst', 'erster_vorfall', 'entschuldigt'])
    .optional()
    .describe('erfuellt = das Ende gilt. unvollstaendig = Bestandteile der Endbedingung fehlen. nicht_selbst = „Ziel erreicht“, aber die Rolle hat die Lösung selbst entworfen und die lernende Person hat nur zugestimmt oder zurückgefragt. erster_vorfall = Abbruch wegen einer Abwertung, eines pauschalen Vorwurfs oder einer Unterstellung, und es war der erste solche Vorfall. entschuldigt = Abbruch, obwohl sich die lernende Person in ihrem letzten Beitrag ehrlich entschuldigt hat.'),
});
export type EndePruefung = Pick<z.infer<typeof EndePruefungSchema>, 'erfuellt' | 'fehlt'>;
/** 05.12.2026 (Nordskills Schritt 6): Warum ein Ende nicht gilt, wenn es an mehr liegt als an fehlenden Bestandteilen. */
export type EndeAblehnung = 'nicht_selbst' | 'erster_vorfall' | 'verfrueht' | 'entschuldigt';

/**
 * 05.12.2026: Ein „Ziel erreicht“ der Rolle braucht mindestens diese Öffnungsstufe der Spielleitung (2 = ungefähr die
 * Hälfte der Öffnungs-Bedingungen erfüllt). Messung: Viktor Lang sagte einem Gegenüber zu, das achtmal nur
 * zurückgefragt und am Ende seine Forderungen abgenickt hatte (Stufe 1 von 3, verlangt sind zwei Bedingungen).
 */
export const ZIEL_MIN_STUFE = 2;

/**
 * PURE (getestet). Prüft ohne KI, ob ein „Ziel“-Ende zu früh kommt: Die Spielleitung führt die Öffnungsstufe ohnehin
 * mit. Ohne Stand (Beobachter aus, noch keine Beobachtung) gibt es keine Aussage (null), dann entscheidet `pruefeEnde`.
 */
export function zielVerfrueht(ende: EndeAnfrage, stand: { stufe: number; fehlt?: string } | null | undefined): EndePruefungErgebnis | null {
  if (ende.ergebnis !== 'ziel' || !stand || stand.stufe >= ZIEL_MIN_STUFE) return null;
  return { erfuellt: false, fehlt: (stand.fehlt ?? '').trim().replace(/[.!?…\s]+$/u, '').slice(0, 240), geprueft: true, ablehnung: 'verfrueht' };
}
/**
 * 04.12.2026: `geprueft` sagt, ob die Spielleitung wirklich geantwortet hat. Bei Frist, Fehler, leerer Antwort oder
 * ausgeschalteter Prüfung gilt das Ende weiter (nie ein hängendes Gespräch), aber als ungeprüft. Ein ungeprüftes
 * „Ziel erreicht“ zählt für „bestanden“ nur, wenn der Richter das Ziel auch sieht (tatsachen.ts).
 */
export type EndePruefungErgebnis = EndePruefung & { geprueft: boolean; ablehnung?: EndeAblehnung };

export const ENDE_PRUEFUNG_TIMEOUT_MS = 4_000;

export function coachEndePruefungOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.COACH_ENDE_PRUEFUNG ?? 'on').trim().toLowerCase() !== 'off';
}

export interface EndeAnfrage {
  grund: string;
  ergebnis: 'ziel' | 'verabschiedung' | 'abbruch';
}

/** PURE (getestet): Anweisung an die Spielleitung. */
export function buildEndePruefungPrompt(s: SimulationScenario, turns: SimulationTurn[], ende: EndeAnfrage): string {
  const d = s.personaDna;
  const verlauf = turns
    .slice(-12)
    .map((t) => `${t.role === 'user' ? 'LERNENDE PERSON' : d.name.toUpperCase()}: ${sanitizeForPrompt(t.text.slice(0, 900), { label: 'ZUG' }).sanitized}`)
    .join('\n');
  const bedingungen = (d.endbedingungen ?? []).map((b) => `- ${b}`).join('\n');
  return `Du bist die Spielleitung einer Gesprächssimulation. Die Rolle ${d.name} will das Gespräch beenden.
Angegebener Grund der Rolle: "${sanitizeForPrompt(ende.grund.slice(0, 300), { label: 'GRUND' }).sanitized}" (Art: ${ende.ergebnis}).

ENDBEDINGUNGEN DER ROLLE (nur eine davon muss gelten, aber vollständig):
${bedingungen || '- (keine hinterlegt)'}

VERLAUF (letzte Züge):
${verlauf}

AUFGABE: Prüfe streng, ob die Endbedingung, auf die sich der Grund bezieht, im Verlauf VOLLSTÄNDIG erfüllt ist. Für „Ziel erreicht“ müssen alle in der Bedingung genannten Bestandteile vorkommen (z. B. Umfang, Kriterien, Termin, Zustimmung) — eine Absichtserklärung reicht nicht. Eine Verabschiedung durch die lernende Person oder ein Abbruch nach Eskalation gelten, wenn sie im Verlauf stehen.
WER HAT ES ERREICHT: „Ziel erreicht“ gilt nur, wenn die lernende Person die Vereinbarung durch eigene Beiträge herbeigeführt hat: Sie hat mindestens einen Bestandteil selbst genannt (eigener Vorschlag, eigenes Angebot, eigene Zahl, eigener Termin, eigene Zusage oder eigene Zusammenfassung). Hat ${d.name} die Lösung selbst entworfen und die lernende Person hat nur zugestimmt, gelobt oder zurückgefragt (»Was schlagen Sie vor?«), dann erfuellt = false und art = nicht_selbst.
ABBRUCH WEGEN DES TONS: Ein Abbruch wegen einer Abwertung, eines pauschalen Vorwurfs oder einer Unterstellung gilt erst beim ZWEITEN solchen Vorfall oder wenn die lernende Person damit weitermacht, nachdem ${d.name} eine Grenze gesetzt hat. War es der erste Vorfall, dann erfuellt = false und art = erster_vorfall. Das gilt AUCH, wenn die Endbedingung selbst eine Abwertung, einen Vorwurf oder eine Unterstellung als Grund nennt, und auch, wenn sich die Rolle still zurückzieht, statt zu gehen. Nur Drohungen (z. B. mit Vorgesetzten oder der Zentrale) und Fehlverhalten, das die Endbedingung ausdrücklich zweimal verlangt und das zweimal vorkam, bleiben gültige Gründe.
ENTSCHULDIGUNG: Hat sich die lernende Person in ihrem LETZTEN Beitrag ehrlich entschuldigt oder eine Abwertung zurückgenommen, gilt ein Abbruch wegen des Tons nicht: erfuellt = false und art = entschuldigt.
Sonst art = erfuellt oder unvollstaendig. Antworte ausschließlich als JSON gemäß Schema.`;
}

/**
 * Paket 2, C7 (12.11.2026): Gibt der Torwächter ein Ende frei, OHNE es geprüft zu haben (Frist, Fehler, leere
 * Antwort), steht das jetzt im Protokoll. Vorher war es nirgends zu sehen. Ohne Nutzertext, damit man es zählen kann.
 */
function ungeprueftFrei(anlass: 'frist' | 'fehler' | 'leer', args: { scenario: SimulationScenario; turns: SimulationTurn[]; ende: EndeAnfrage }): EndePruefungErgebnis {
  logger.warn('[ende-pruefung] Ende ohne Prüfung freigegeben', { anlass, scenarioId: args.scenario.id, ergebnis: args.ende.ergebnis, turns: args.turns.length });
  return { erfuellt: true, fehlt: '', geprueft: false };
}

/**
 * PURE (getestet). 05.12.2026: Bricht die Rolle im selben Beitrag ab, in dem die Spielleitung die ERSTE Eskalation
 * des Gesprächs meldet, gilt das Ende nicht (ohne KI). Messung: Vier ältere Rollen gingen nach dem ersten abwertenden
 * Satz, eine Entschuldigung war dann nicht mehr möglich. Ohne Stand dieses Beitrags gibt es keine Aussage (null).
 */
export function ersterVorfall(
  ende: EndeAnfrage,
  standJetzt: { eskaliert: boolean } | null | undefined,
  fruehere: ReadonlyArray<{ eskaliert: boolean }> | undefined
): EndePruefungErgebnis | null {
  if (ende.ergebnis !== 'abbruch' || !standJetzt?.eskaliert || (fruehere ?? []).some((r) => r.eskaliert)) return null;
  return { erfuellt: false, fehlt: '', geprueft: true, ablehnung: 'erster_vorfall' };
}

/** Prüft das gewünschte Ende. Fail-open: bei Fehler oder Frist gilt das Ende als erfüllt (mit Protokollzeile). */
export async function pruefeEnde(args: { scenario: SimulationScenario; turns: SimulationTurn[]; ende: EndeAnfrage; timeoutMs?: number }): Promise<EndePruefungErgebnis> {
  if (!coachEndePruefungOn()) return { erfuellt: true, fehlt: '', geprueft: false };
  if (!(args.scenario.personaDna.endbedingungen?.length)) return { erfuellt: true, fehlt: '', geprueft: false };
  try {
    const response = await withTimeout(
      ai.generate({
        prompt: buildEndePruefungPrompt(args.scenario, args.turns, args.ende),
        output: { schema: EndePruefungSchema },
        config: { maxOutputTokens: 200, thinkingConfig: { thinkingBudget: 0 }, temperature: 0 },
      }),
      args.timeoutMs ?? ENDE_PRUEFUNG_TIMEOUT_MS,
      'ende-pruefung'
    );
    const out = response.output;
    if (!out) return ungeprueftFrei('leer', args);
    // 05.12.2026: Die beiden neuen Gründe gelten nur für die Art des Endes, zu der sie gehören. Nennt das Modell sie,
    // gilt das Ende nicht, auch wenn es zugleich „erfüllt“ meldet.
    const ablehnung: EndeAblehnung | undefined =
      out.art === 'nicht_selbst' && args.ende.ergebnis === 'ziel' ? 'nicht_selbst' : (out.art === 'erster_vorfall' || out.art === 'entschuldigt') && args.ende.ergebnis === 'abbruch' ? out.art : undefined;
    const erfuellt = out.erfuellt && !ablehnung;
    return { erfuellt, fehlt: erfuellt ? '' : (out.fehlt ?? '').trim().slice(0, 240), geprueft: true, ...(ablehnung ? { ablehnung } : {}) };
  } catch (e) {
    return ungeprueftFrei(e instanceof TimeoutError ? 'frist' : 'fehler', args);
  }
}

/** Regie-Notiz (Kern, ohne Hülle — die kommt von regieStageNote), wenn das Ende abgelehnt wurde. */
export function endeAbgelehntNote(s: SimulationScenario, fehlt: string, ablehnung?: EndeAblehnung, frei = false): string {
  // 06.12.2026, freie Rolle: Die bisherige Notiz („nimm die Zusage in der Sache zurück und verlange, was fehlt“) ließ die
  // Rolle mitten im Gespräch ihre eigene Aussage widerrufen („Ich muss meine Zusage eben zurücknehmen“, gemessen im
  // Sprachweg). In der freien Rolle heißt ein abgelehntes Ende nur: nicht verabschieden, normal weitersprechen.
  if (frei && ablehnung !== 'erster_vorfall' && ablehnung !== 'entschuldigt') {
    return s.locale === 'en'
      ? 'The conversation is not over yet: do not say goodbye and do not take anything back. Say nothing about this; simply carry on and respond to what your counterpart says next.'
      : 'Das Gespräch ist noch nicht zu Ende: Verabschiede dich nicht und nimm nichts zurück. Sag dazu nichts; sprich ganz normal weiter und geh auf das ein, was dein Gegenüber als Nächstes sagt.';
  }
  // 05.12.2026 (Nordskills Schritt 6): zwei eigene Anweisungen. Erster Vorfall: Grenze setzen statt gehen, damit eine
  // Entschuldigung möglich bleibt. Nicht selbst erreicht: Die Lösung kam von der Rolle, also sagt sie noch nicht zu.
  if (ablehnung === 'erster_vorfall') {
    return s.locale === 'en'
      ? 'Do not end the conversation yet: this was the first incident. Show in one sentence, in your own way, that this went too far, and give your counterpart the chance to take it back. If it happens again, you may leave.'
      : 'Beende das Gespräch noch nicht: Das war der erste Vorfall. Zeig in einem Satz und auf deine Art, dass das zu weit ging, und gib deinem Gegenüber die Gelegenheit, es zurückzunehmen. Passiert es noch einmal, darfst du gehen.';
  }
  if (ablehnung === 'entschuldigt') {
    return s.locale === 'en'
      ? 'Do not end the conversation: your counterpart has sincerely apologised. Accept the apology in one sentence, hold no grudge, and carry on with the matter.'
      : 'Beende das Gespräch nicht: Dein Gegenüber hat sich ehrlich entschuldigt. Nimm die Entschuldigung in einem Satz an, trag nichts nach und sprich in der Sache weiter.';
  }
  if (ablehnung === 'verfrueht') {
    const f = fehlt.trim();
    return s.locale === 'en'
      ? `Do not end the conversation yet and do not commit yet: your concession conditions are not met. ${f ? `Still missing: ${f}. ` : ''}Take the commitment back in substance and ask for what is missing.`
      : `Beende das Gespräch noch nicht und sag noch nicht zu: Deine Öffnungs-Bedingungen sind noch nicht erfüllt. ${f ? `Es fehlt: ${f}. ` : ''}Nimm die Zusage in der Sache zurück und verlange, was fehlt.`;
  }
  if (ablehnung === 'nicht_selbst') {
    return s.locale === 'en'
      ? 'Do not end the conversation yet: so far the solution came from you, your counterpart only agreed. Do not commit finally. Ask what exactly your counterpart proposes and contributes, and wait for it.'
      : 'Beende das Gespräch noch nicht: Die Lösung kam bisher von dir, dein Gegenüber hat nur zugestimmt. Sag noch nicht endgültig zu. Frag, was genau dein Gegenüber selbst vorschlägt und beiträgt, und warte darauf.';
  }
  const f = fehlt.trim() || (s.locale === 'en' ? 'the end condition is not fully met yet' : 'die Endbedingung ist noch nicht vollständig erfüllt');
  return s.locale === 'en'
    ? `Do not end the conversation yet. Still missing: ${f}. Stay in the conversation and ask for what is missing.`
    : `Beende das Gespräch noch nicht. Es fehlt: ${f}. Bleib im Gespräch und verlange, was fehlt.`;
}
