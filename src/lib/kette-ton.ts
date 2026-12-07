'use client';

/**
 * Tonwiedergabe im Sprechweg „Kette“ (06.12.2026, Blueprint 7.4): Die Antwort der Rolle kommt Satz für Satz als
 * MP3 vom Server. Die Stücke werden in ihrer Reihenfolge lückenlos hintereinander gespielt. Redet die Person
 * hinein, ist sofort Ruhe, und `stopp()` sagt, wie viele Sätze zu hören waren.
 *
 * Der Kontext entsteht im Klick (`entsperren()`), sonst bleibt der Browser stumm.
 */
export interface KettenTon {
  /** Im Klick aufrufen: Kontext anlegen oder fortsetzen. */
  entsperren(): void;
  /** Ein Tonstück anhängen; gespielt wird in der Reihenfolge der Aufrufe. */
  spiele(mp3: ArrayBuffer): void;
  /** Sofort still, Warteschlange leer. Rückgabe: so viele der angehängten Stücke waren (so gut wie) ganz zu hören. */
  stopp(): number;
  /** Es läuft Ton, oder es ist noch ein Stück in Arbeit. */
  laeuft(): boolean;
  /** Coach-Pause: Wiedergabe anhalten und an derselben Stelle fortsetzen. */
  pausiere(on: boolean): void;
  /** Meldet, ob gerade Ton der Rolle zu hören ist. */
  onSpricht(cb: (spricht: boolean) => void): void;
  /** Meldet, wenn alles Angehängte zu Ende gespielt ist. */
  onLeer(cb: () => void): void;
  schliessen(): void;
}

interface Stueck {
  start: number;
  dauer: number;
  quelle: AudioBufferSourceNode;
}

/** Anteil eines Stücks, ab dem es als gehört zählt (07.12.2026: 0,4; ein angefangener Satz soll im Verlauf stehen, mit „…“). */
export const GEHOERT_ANTEIL = 0.4;

/** Wie viele Stücke in Folge waren bis `jetzt` (so gut wie) ganz zu hören? Reine Rechnung, getestet. */
export function gehoerteStuecke(stuecke: ReadonlyArray<{ start: number; dauer: number }>, jetzt: number): number {
  let n = 0;
  for (const s of stuecke) {
    if (jetzt - s.start >= s.dauer * GEHOERT_ANTEIL) n++;
    else break;
  }
  return n;
}

export function createKettenTon(): KettenTon {
  type Fenster = Window & { webkitAudioContext?: typeof AudioContext };
  let ctx: AudioContext | null = null;
  let naechste = 0;
  let stuecke: Stueck[] = [];
  let inArbeit = 0;
  let durchgang = 0;
  let kette: Promise<void> = Promise.resolve();
  let spricht = false;
  let geschlossen = false;
  let spricktCb: (s: boolean) => void = () => {};
  let leerCb: () => void = () => {};

  const setSpricht = (s: boolean) => {
    if (spricht === s) return;
    spricht = s;
    spricktCb(s);
  };

  const kontext = (): AudioContext | null => {
    if (geschlossen) return null;
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as Fenster).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    return ctx;
  };

  const pruefeLeer = () => {
    if (inArbeit > 0) return;
    const c = ctx;
    if (!c) return;
    const ende = stuecke.length ? stuecke[stuecke.length - 1].start + stuecke[stuecke.length - 1].dauer : 0;
    if (c.currentTime >= ende - 0.02) {
      // Alles gespielt: Die nächste Antwort zählt ihre Stücke wieder von vorn (für „was zu hören war“).
      stuecke = [];
      naechste = 0;
      setSpricht(false);
      leerCb();
    }
  };

  return {
    entsperren() {
      const c = kontext();
      if (c && c.state === 'suspended') void c.resume().catch(() => {});
    },
    spiele(mp3) {
      const c = kontext();
      if (!c) return;
      const lauf = durchgang;
      inArbeit++;
      // Die Kette hält die Reihenfolge, auch wenn ein späteres Stück schneller entschlüsselt ist.
      kette = kette
        .then(async () => {
          const puffer = await c.decodeAudioData(mp3.slice(0));
          if (lauf !== durchgang || geschlossen) return;
          const quelle = c.createBufferSource();
          quelle.buffer = puffer;
          quelle.connect(c.destination);
          const start = Math.max(c.currentTime + 0.03, naechste);
          naechste = start + puffer.duration;
          stuecke.push({ start, dauer: puffer.duration, quelle });
          quelle.onended = () => {
            if (lauf === durchgang) pruefeLeer();
          };
          quelle.start(start);
          setSpricht(true);
        })
        .catch(() => {
          /* Ein Stück ohne Ton: Die Antwort steht als Text da. */
        })
        .finally(() => {
          inArbeit = Math.max(0, inArbeit - 1);
          if (lauf === durchgang) pruefeLeer();
        });
    },
    stopp() {
      const c = ctx;
      const gehoert = c ? gehoerteStuecke(stuecke, c.currentTime) : 0;
      durchgang++;
      for (const s of stuecke) {
        try {
          s.quelle.onended = null;
          s.quelle.stop();
        } catch {
          /* schon zu Ende */
        }
      }
      stuecke = [];
      naechste = 0;
      inArbeit = 0;
      kette = Promise.resolve();
      setSpricht(false);
      return gehoert;
    },
    laeuft() {
      if (inArbeit > 0) return true;
      const c = ctx;
      if (!c || !stuecke.length) return false;
      const letzte = stuecke[stuecke.length - 1];
      return c.currentTime < letzte.start + letzte.dauer - 0.02;
    },
    pausiere(on) {
      const c = ctx;
      if (!c) return;
      if (on && c.state === 'running') void c.suspend().catch(() => {});
      if (!on && c.state === 'suspended') void c.resume().catch(() => {});
    },
    onSpricht(cb) {
      spricktCb = cb;
    },
    onLeer(cb) {
      leerCb = cb;
    },
    schliessen() {
      if (geschlossen) return;
      this.stopp();
      geschlossen = true;
      const c = ctx;
      ctx = null;
      if (c) void c.close().catch(() => {});
    },
  };
}
