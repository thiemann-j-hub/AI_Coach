/**
 * Regeln des Sprechwegs „Kette“ (06.12.2026, Blueprint 7.4), rein und getestet:
 *   - Geduld: Ist der Satz fertig, geht es nach rund einer Sekunde weiter; ist er angefangen, wartet die Rolle länger.
 *   - Echo: Was das Mikrofon von der Stimme der Rolle aufnimmt, ist kein Beitrag der Person.
 *   - Ereignisse: der Datenstrom der Antwort (`data: {…}` je Zeile).
 */

/** Wartezeit nach einem fertigen Satz. */
export const WARTE_FERTIG_MS = 500;
/** Wartezeit, wenn der Satz angefangen wirkt. */
export const WARTE_OFFEN_MS = 2400;

const OFFENE_ENDEN = new Set([
  'und', 'oder', 'aber', 'weil', 'dass', 'wenn', 'also', 'denn', 'sondern', 'obwohl', 'damit', 'ob', 'als', 'wie', 'äh', 'ähm', 'hm',
  'and', 'or', 'but', 'because', 'that', 'if', 'so', 'um', 'uh',
]);

function woerter(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Wirkt der Beitrag abgeschlossen? Dann genügt die kurze Wartezeit. */
export function satzFertig(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (!/[.!?]["»“”’)]*$/.test(t)) return false;
  const w = woerter(t);
  if (w.length < 3) return false;
  return !OFFENE_ENDEN.has(w[w.length - 1]);
}

export function wartezeitMs(text: string): number {
  return satzFertig(text) ? WARTE_FERTIG_MS : WARTE_OFFEN_MS;
}

/**
 * Stammt das Erkannte aus dem Lautsprecher? Ja, wenn (fast) alle Wörter in dem stehen, was die Rolle gerade sagt.
 * Kurze Schnipsel aus ein, zwei Wörtern gelten nur dann als eigener Beitrag, wenn kein einziges davon vorkommt.
 */
export function istEcho(erkannt: string, rolle: string): boolean {
  const e = woerter(erkannt);
  if (!e.length) return true;
  const r = new Set(woerter(rolle));
  if (!r.size) return false;
  const treffer = e.filter((w) => r.has(w)).length;
  if (e.length <= 2) return treffer > 0;
  return treffer / e.length >= 0.7;
}

/** Reicht das Erkannte, um der Rolle ins Wort zu fallen? Ein Räuspern oder ein einzelnes „ja“ unterbricht nicht. */
export function unterbrichtDieRolle(erkannt: string, rolle: string): boolean {
  if (istEcho(erkannt, rolle)) return false;
  return woerter(erkannt).length >= 2;
}

export type KettenEreignis =
  | { t: 'satz'; i: number; text: string }
  | { t: 'ton'; i: number; b64?: string; fehlt?: boolean }
  | { t: 'fertig'; reply: string; turnCount: number; userTurnsLeft: number; timeUp: boolean }
  | { t: 'fehler' };

/** Liest ganze Ereignisse aus dem Puffer; der unvollständige Rest bleibt für das nächste Stück stehen. */
export function leseEreignisse(puffer: string): { ereignisse: KettenEreignis[]; rest: string } {
  const ereignisse: KettenEreignis[] = [];
  let rest = puffer;
  for (;;) {
    const i = rest.indexOf('\n\n');
    if (i < 0) break;
    const block = rest.slice(0, i);
    rest = rest.slice(i + 2);
    for (const zeile of block.split('\n')) {
      if (!zeile.startsWith('data:')) continue;
      try {
        const o = JSON.parse(zeile.slice(5)) as KettenEreignis;
        if (o && typeof o === 'object' && typeof (o as { t?: unknown }).t === 'string') ereignisse.push(o);
      } catch {
        /* unvollständige Zeile: überspringen */
      }
    }
  }
  return { ereignisse, rest };
}

/** MP3 aus dem Ereignis (base64) als Bytes. */
export function tonBytes(b64: string): ArrayBuffer {
  const roh = atob(b64);
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes.buffer;
}
