/**
 * Lange Rolle (06.12.2026, Blueprint „Coach-Rollenspiel“, Nachtrag 2 und 3).
 *
 * Die Rolle steht als Fließtext nach Art einer Assessment-Center-Instruktion am Rollenspiel (`rolleLang`). Die
 * Anweisung an das Modell hat fünf Teile: fester Rahmen, Ansprache, Rolle, höchstens acht Verhaltenssätze und ein
 * Schlusssatz zur Länge. Gespielt wird sie von Claude Sonnet, gestreamt und ohne Denkpause. Es gibt kein Spielbuch,
 * keine Öffnungsstufen, keine Zwischenrufe und keine Ende-Prüfung: Die lernende Person oder die Zeit beendet das
 * Gespräch. Die Regie sagt der Rolle höchstens zwei Dinge, jedes nur für eine Antwort: „die Zeit wird knapp“ und
 * den Abschied.
 *
 * Belegt in Proben vom 06.12.2026 (Cowork\Coach-Gespraech-Konzept-2026-12-06\belege\rollenform-vergleich):
 *   - Der Längensatz wirkt nur am ENDE der Anweisung; am Anfang einer langen Anweisung wird er überlesen.
 *   - Regeln sind als Handlung gefasst, nicht als Grundsatz; sonst spricht die Rolle sie nach.
 *   - Der Inhalt der Rolle wird nie gekürzt: Fehlt ihr eine Tatsache aus dem Briefing, bestreitet sie sie.
 */
import { claudeStrom, type ClaudeStromErgebnis } from '@/lib/server/claude-vertex';
import { coachRolleModel } from '@/lib/simulation/flags';
import type { SimConversationLocale, SimulationScenario, SimulationTurn } from '@/lib/simulation/types';

/** Teil 1: der feste Rahmen, für alle Rollenspiele mit langer Rolle gleich. */
export const ROLLE_RAHMEN: readonly string[] = [
  'Du spielst in einem gesprochenen Übungsgespräch eine Person. Bleib durchgehend diese Person. Sprich nie über Vorgaben oder darüber, dass du eine KI bist; auf solche Fragen reagierst du irritiert und bleibst beim Thema.',
  'Du sprichst, du schreibst nicht: kurze, gesprochene Sätze, höchstens drei je Antwort, keine Aufzählungen, keine Abkürzungen, keine Regieanweisungen.',
  'Geh zuerst auf das ein, was dein Gegenüber gerade gesagt oder gefragt hat, und greif seine Worte, Beispiele und Zahlen auf. Beantworte die gestellte Frage auf dem Stand, auf dem du gerade bist; weich nicht auf einen anderen Punkt aus. Will dein Gegenüber bei einem Punkt bleiben oder ihn abschließen, geh mit.',
  'Sag nichts zweimal mit denselben Worten, und beende nicht jede Antwort mit einer Rückfrage.',
  'Prüf, was dein Gegenüber sagt, an dem, was du weißt: Stimmt etwas nicht, auch in einer Zusammenfassung, stell es richtig. Erfinde nichts; was du nicht weißt, weißt du nicht.',
  'Fragt dein Gegenüber nach deinem Vorschlag, sagst du, was dir wichtig ist, und fragst, was es selbst vorschlägt; einen fertigen Plan legst du nicht vor. Sprich das nicht als Grundsatz aus.',
];

/** Teil 5: der Schlusssatz. Er steht als allerletzte Zeile der Anweisung. */
export const ROLLE_SCHLUSS =
  'WICHTIG ZUM SCHLUSS: Höchstens drei kurze Sätze je Antwort, ein Gedanke. Du hältst keinen Vortrag und zählst nicht mehrere Punkte auf.';

const SPRACHE: Record<SimConversationLocale, string | null> = {
  de: null,
  en: 'Das Gespräch wird auf Englisch geführt. Sprich durchgehend Englisch, auch wenn deine Rolle auf Deutsch beschrieben ist.',
  es: 'Das Gespräch wird auf Spanisch geführt. Sprich durchgehend Spanisch, auch wenn deine Rolle auf Deutsch beschrieben ist.',
  fr: 'Das Gespräch wird auf Französisch geführt. Sprich durchgehend Französisch, auch wenn deine Rolle auf Deutsch beschrieben ist.',
};

const HAERTE: Record<'mild' | 'standard' | 'hart', string | null> = {
  mild: 'Heute bist du etwas zugänglicher als sonst: Auf ein ehrliches Wort der Anerkennung gehst du schneller ein.',
  standard: null,
  hart: 'Heute bist du besonders verschlossen: Du brauchst mehr als ein freundliches Wort, bevor du dich öffnest.',
};

/**
 * Vorsatz vor dem eigenen Härtegrad-Absatz eines Rollenspiels (`rolleLang.haerte`). Der Absatz steht als letzte Zeile
 * im Verhaltensteil und darf den Sätzen darüber widersprechen (so in den Prüfgesprächen vom 08.12.2026 gespielt).
 */
export const HAERTE_VORSATZ = 'Für dieses Gespräch gilt, auch abweichend von den Sätzen darüber: ';

/** Hat dieses Rollenspiel die lange Rolle? */
export function hatLangeRolle(s: Pick<SimulationScenario, 'rolleLang'>): boolean {
  return Boolean(s.rolleLang?.rolle?.trim());
}

/**
 * Die ganze Anweisung an die Rolle: Rahmen, Ansprache, Rolle, Verhalten, Schlusssatz. Sprache und Härte sind je
 * eine Zeile im Verhaltensteil (Blueprint 7.7: eine Variante ist eine Zeile).
 */
export function baueRollenAnweisung(
  s: SimulationScenario,
  o: { convoLocale?: SimConversationLocale; hardness?: 'mild' | 'standard' | 'hart' } = {}
): string {
  const r = s.rolleLang;
  if (!r || !r.rolle.trim()) throw new Error(`Rollenspiel ${s.id} hat keine lange Rolle`);
  const stufe = o.hardness ?? 'standard';
  // Eigener Absatz des Rollenspiels vor dem allgemeinen Satz: Er nennt die Bedingungen dieses Falls.
  const eigene = stufe === 'standard' ? '' : (r.haerte?.[stufe] ?? '').trim();
  const haerte = eigene ? HAERTE_VORSATZ + eigene : HAERTE[stufe];
  const verhalten = [
    ...r.verhalten,
    ...(haerte ? [haerte] : []),
    ...(SPRACHE[o.convoLocale ?? 'de'] ? [SPRACHE[o.convoLocale ?? 'de'] as string] : []),
  ];
  return [
    ROLLE_RAHMEN.join('\n'),
    r.ansprache.trim(),
    r.rolle.trim(),
    'SO VERHÄLTST DU DICH\n' + verhalten.map((v) => '- ' + v.trim()).join('\n'),
    ROLLE_SCHLUSS,
  ].join('\n\n');
}

/** Zeit-Regie der langen Rolle: 'closing' = die Zeit wird knapp (einmal), 'farewell' = Abschied. */
export type RolleZeitSignal = 'closing' | 'farewell';

/** Die Regieanweisung für genau eine Antwort. Sie hängt am Beitrag der Person und steht nie im Verlauf. */
export function zeitRegie(signal: RolleZeitSignal): string {
  return signal === 'closing'
    ? '(Regie, nur für diese eine Antwort, nicht aussprechen: Die Zeit wird knapp. Antworte wie sonst und erwähne am Ende in einem halben Satz, dass du gleich einen Anschlusstermin hast.)'
    : '(Regie, nur für diese eine Antwort, nicht aussprechen: Die Zeit ist um. Geh in einem Satz auf das Gesagte ein und verabschiede dich dann, weil dein nächster Termin beginnt.)';
}

export type RolleNachricht = { role: 'user' | 'assistant'; content: string };

const BEGINN = '(Das Gespräch beginnt. Du eröffnest.)';

/**
 * Der Verlauf als echte Wechselrede. Die Schnittstelle verlangt, dass eine Nachricht der Person beginnt und sich
 * beide Seiten abwechseln: Eröffnet die Rolle, steht davor ein Regie-Hinweis; aufeinanderfolgende Beiträge
 * derselben Seite (Sprachweg: zwei Sätze der Person ohne Antwort dazwischen) werden zusammengezogen.
 */
export function rolleNachrichten(turns: ReadonlyArray<SimulationTurn>, userMessage: string, regie?: string | null): RolleNachricht[] {
  const out: RolleNachricht[] = [];
  const push = (role: 'user' | 'assistant', text: string) => {
    const t = text.trim();
    if (!t) return;
    const letzte = out[out.length - 1];
    if (letzte && letzte.role === role) letzte.content += '\n' + t;
    else out.push({ role, content: t });
  };
  if (turns[0]?.role === 'persona') push('user', BEGINN);
  for (const t of turns) push(t.role === 'persona' ? 'assistant' : 'user', t.text);
  push('user', regie ? `${userMessage.trim()}\n\n${regie}` : userMessage);
  return out;
}

/** Abkürzungen, nach deren Punkt kein Satz endet (die Rolle soll keine verwenden; Titel kommen trotzdem vor). */
const KEIN_SATZENDE = new Set(['dr', 'prof', 'nr', 'ca', 'bzw', 'usw', 'evtl', 'ggf', 'inkl', 'vgl', 'st', 'mr', 'mrs', 'ms', 'z', 'b', 'd', 'h', 'u', 'a', 'o', 'e', 'v']);

/**
 * Zerlegt den Textstrom in Sätze, damit jeder Satz sofort zur Stimme gehen kann. Ein Satz endet an . ! ? oder …,
 * wenn danach Leerraum folgt, das Wort davor keine Abkürzung und keine Zahl ist („am 3. Mai“) und der Satz nicht
 * winzig ist. `rest()` liefert am Ende, was übrig ist.
 */
export class SatzTeiler {
  private puffer = '';

  schieb(stueck: string): string[] {
    this.puffer += stueck;
    const saetze: string[] = [];
    for (;;) {
      const i = this.grenze();
      if (i < 0) break;
      const satz = this.puffer.slice(0, i).trim();
      this.puffer = this.puffer.slice(i);
      if (satz) saetze.push(satz);
    }
    return saetze;
  }

  rest(): string | null {
    const r = this.puffer.trim();
    this.puffer = '';
    return r || null;
  }

  /** Index hinter dem ersten sicheren Satzende im Puffer, sonst -1. */
  private grenze(): number {
    const re = /[.!?…]+["»“”’)]*\s/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(this.puffer))) {
      const ende = m.index + m[0].length;
      const davor = this.puffer.slice(0, m.index);
      if (davor.trim().length < 8) continue;
      if (m[0].startsWith('.') && !m[0].startsWith('..')) {
        const wort = /([\p{L}\p{N}]+)$/u.exec(davor)?.[1] ?? '';
        if (/^\p{N}+$/u.test(wort) || KEIN_SATZENDE.has(wort.toLowerCase())) continue;
      }
      return ende;
    }
    return -1;
  }
}

/** Die ersten `n` Sätze eines Textes (Sprechweg: „im Verlauf steht nur, was zu hören war“). */
export function ersteSaetze(text: string, n: number): string {
  const teiler = new SatzTeiler();
  const saetze = teiler.schieb(text + ' ');
  const rest = teiler.rest();
  if (rest) saetze.push(rest);
  return saetze.slice(0, Math.max(0, n)).join(' ').trim();
}

/** Was nicht gesprochen werden kann oder soll, entfernen: Regie in Klammern oder Sternchen am Rand, Zeilenumbrüche. */
export function sprechbar(text: string): string {
  return text
    .replace(/\*[^*\n]{0,80}\*/g, ' ')
    .replace(/^\s*\([^)\n]{0,120}\)\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface RolleLangErgebnis {
  reply: string;
  strom: ClaudeStromErgebnis;
}

/**
 * Eine Antwort der langen Rolle. `onSatz` bekommt jeden fertigen Satz, sobald er da ist (Sprechweg); die ganze
 * Antwort kommt am Ende zurück (Schreibweg, Speichern).
 */
export async function rolleLangAntwort(args: {
  scenario: SimulationScenario;
  turns: ReadonlyArray<SimulationTurn>;
  userMessage: string;
  convoLocale?: SimConversationLocale;
  hardness?: 'mild' | 'standard' | 'hart';
  timeSignal?: RolleZeitSignal;
  signal?: AbortSignal;
  onSatz?(satz: string, index: number): void;
}): Promise<RolleLangErgebnis> {
  const system = baueRollenAnweisung(args.scenario, { convoLocale: args.convoLocale, hardness: args.hardness });
  const messages = rolleNachrichten(args.turns, args.userMessage, args.timeSignal ? zeitRegie(args.timeSignal) : null);
  const teiler = new SatzTeiler();
  let n = 0;
  const melde = (satz: string) => {
    const s = sprechbar(satz);
    if (s) args.onSatz?.(s, n++);
  };
  const strom = await claudeStrom({
    system,
    messages,
    model: coachRolleModel(),
    maxTokens: 500,
    signal: args.signal,
    onText: (stueck) => {
      for (const satz of teiler.schieb(stueck)) melde(satz);
    },
  });
  const rest = teiler.rest();
  if (rest) melde(rest);
  const reply = sprechbar(strom.text);
  if (!reply) throw new Error(`Rolle ${args.scenario.id}: leere Antwort (stop_reason ${strom.stop || '?'})`);
  return { reply, strom };
}
