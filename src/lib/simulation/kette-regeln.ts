/**
 * Regeln des Sprechwegs „Kette“ (06.12.2026, Blueprint 7.4), rein und getestet:
 *   - Redeende: wie lange die Rolle nach dem letzten Wort der Person still bleibt (Geduld) und wie früh der Beitrag
 *     schon an den Server geht (vorab). Beides hängt davon ab, wie der Beitrag endet.
 *   - Freigabe: wann eine vorab erzeugte Antwort hörbar werden darf.
 *   - Echo: Was das Mikrofon von der Stimme der Rolle aufnimmt, ist kein Beitrag der Person.
 *   - Ereignisse: der Datenstrom der Antwort (`data: {…}` je Block).
 *
 * 07.12.2026 (Owner-Probe mit Dr. Nolan): Die Rolle fiel ins Wort, wenn er mitten im Satz überlegte. Azure setzt an
 * jede Sprechpause einen Punkt („…, dass sie.“, „…, dann.“); ein Punkt sagt deshalb nichts darüber, ob jemand
 * fertig ist. Maßgeblich sind das Fragezeichen, das letzte Wort und ein abgebrochener Nebensatz.
 */

/** So viel Stille schließt bei Azure einen Satzteil ab (Einstellung an der Erkennung). */
export const SEGMENT_STILLE_MS = 600;

/** Wie ein Beitrag endet: mit einer Frage, als fertiger Satz oder angefangen. */
export type EndeArt = 'frage' | 'fertig' | 'offen';

/** Geduld: So lange nach dem letzten Wort der Person bleibt die Rolle still. */
export const GEDULD_MS: Readonly<Record<EndeArt, number>> = { frage: 1300, fertig: 2000, offen: 4500 };

/** Vorab: So lange nach dem erkannten Satzteil geht der Beitrag schon an den Server (die Antwort entsteht dann). */
export const VORAB_MS: Readonly<Record<EndeArt, number>> = { frage: 300, fertig: 500, offen: 1500 };

/**
 * Wörter, nach denen ein Satz fast nie zu Ende ist. Bewusst ohne Verbzusätze („an“, „mit“, „zu“, „auf“: „Ich rufe
 * Sie an.“; darum auch ohne englisch „an“), ohne Formen, die auch Verben sind („meine“, „meinen“) und ohne Wörter, die oft am Satzende stehen („auch“, „so“, „schon“, „das“, „die“).
 */
const OFFENE_ENDEN = new Set([
  'und', 'oder', 'aber', 'sondern', 'denn', 'weil', 'dass', 'daß', 'wenn', 'ob', 'obwohl', 'also', 'außerdem',
  'beziehungsweise', 'sowie', 'nämlich', 'dann', 'noch',
  'äh', 'ähm', 'öhm', 'hm', 'hmm',
  'für', 'von', 'vom', 'zum', 'zur', 'beim', 'im', 'am', 'bei', 'in', 'gegen', 'ohne',
  'der', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'mein', 'unsere',
  'unseren', 'unserem', 'ihre', 'ihren', 'ihrem', 'seine', 'seinen', 'seinem', 'dieser', 'diesen', 'diesem', 'dieses',
  'and', 'or', 'but', 'because', 'that', 'the', 'a', 'of', 'for', 'with', 'my', 'your', 'um', 'uh',
]);

/** Ein Nebensatz, der mit diesen Wörtern beginnt und nach höchstens zwei Wörtern aufhört, ist abgebrochen. */
const NEBENSATZ_ANFANG = new Set([
  'dass', 'daß', 'weil', 'wenn', 'ob', 'obwohl', 'damit', 'falls', 'sodass', 'nachdem', 'sobald', 'solange', 'indem', 'bevor',
  'that', 'because', 'if', 'whether', 'although', 'unless',
]);

function woerter(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** Wie endet der Beitrag? Fragezeichen: Frage. Offenes letztes Wort oder abgebrochener Nebensatz: angefangen. */
export function endeArt(text: string): EndeArt {
  const t = text.trim();
  if (!t) return 'offen';
  if (/\?["»“”’)]*$/.test(t)) return 'frage';
  const ohneSchluss = t.replace(/[.!…]+["»“”’)]*$/, '');
  const w = woerter(ohneSchluss);
  if (!w.length) return 'offen';
  if (OFFENE_ENDEN.has(w[w.length - 1]) && !/\bbis dann$/i.test(ohneSchluss)) return 'offen';
  const teile = ohneSchluss.split(/[,;:–—]|[.!?…]\s/);
  const letzterTeil = woerter(teile[teile.length - 1] ?? '');
  if (letzterTeil.length > 0 && letzterTeil.length <= 2 && NEBENSATZ_ANFANG.has(letzterTeil[0])) return 'offen';
  return 'fertig';
}

/** Geduld nach dem letzten Wort, abhängig davon, wie der Beitrag endet. */
export function geduldMs(text: string): number {
  return GEDULD_MS[endeArt(text)];
}

/** Wartezeit bis zum Vorab-Senden nach einem erkannten Satzteil. */
export function sendeWartezeitMs(text: string): number {
  return VORAB_MS[endeArt(text)];
}

/** Wo steht eine vorab erzeugte Antwort? Zuhören (Geduld läuft), überlegen (Geduld vorbei, noch nichts da), frei. */
export type FreigabeStand = 'zuhoeren' | 'denkt' | 'frei';

export function freigabeStand(p: { jetzt: number; ab: number; tonDa: boolean; textDa: boolean; fertig: boolean; tonAus: boolean }): FreigabeStand {
  if (p.jetzt < p.ab) return 'zuhoeren';
  return p.fertig || (p.tonAus ? p.textDa : p.tonDa) ? 'frei' : 'denkt';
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
