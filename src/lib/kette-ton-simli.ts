'use client';

/**
 * Gesicht auf dem Sprechweg „Kette“ (08.12.2026, Blueprint Nachtrag 6, Station A).
 *
 * Die Kette liefert die Antwort der Rolle Satz für Satz als MP3. Ohne Gesicht spielt sie `kette-ton.ts` selbst ab.
 * Mit Gesicht geht derselbe Ton an Simli (`live-simli.ts`), und Simli liefert Bild und Ton lippensynchron zurück.
 * Diese Datei gibt der Sitzung bei Simli dieselbe Schnittstelle wie dem eigenen Tonweg (`KettenTon`); die
 * Gesprächssteuerung (`kette-steuerung.ts`) merkt keinen Unterschied.
 *
 *   - Jedes Stück wird im Browser entpackt (24 kHz, wie der Server es liefert) und in der Reihenfolge der Aufrufe an
 *     Simli gegeben.
 *   - „Spricht“ meldet Simli selbst. Zwischen Senden und Hören liegt eine kurze Strecke; in ihr gilt der Ton als
 *     laufend, damit die Antwort nicht vorzeitig als fertig zählt.
 *   - Redet die Person hinein, verwirft Simli den Rest. Wie viele Sätze zu hören waren, ergibt sich aus der Zeit,
 *     in der Simli „spricht“ gemeldet hat.
 *   - Meldet Simli nichts (Störung), räumt ein Wächter nach der Spieldauer plus Frist auf.
 * Rein und getestet: die Zählung der gehörten Stücke und der Ablauf mit einer nachgestellten Sitzung.
 */
import { GEHOERT_ANTEIL, type KettenTon } from './kette-ton';
import type { LiveSimli } from './live-simli';

/** So lange darf es nach dem Senden dauern, bis Simli den Ton hörbar macht oder sein Ende meldet. */
export const SIMLI_FRIST_MS = 4000;
/** Kommt „still“ deutlich vor dem Ende des gesendeten Tons, ist das nächste Stück noch unterwegs. */
const UNTERWEGS_MS = 200;

/** Entpackt ein MP3-Stück zu PCM (16 Bit, 24 kHz, Mono). */
export type Mp3Dekoder = (mp3: ArrayBuffer) => Promise<ArrayBuffer>;

/** PURE (getestet): Wie viele Stücke in Folge waren bei `gehoertMs` hörbarer Zeit (so gut wie) ganz zu hören? */
export function gehoerteStueckeNachMs(dauernMs: ReadonlyArray<number>, gehoertMs: number): number {
  let n = 0;
  let start = 0;
  for (const d of dauernMs) {
    if (gehoertMs - start >= d * GEHOERT_ANTEIL) n++;
    else break;
    start += d;
  }
  return n;
}

/** Der Decoder des Browsers. Er rechnet beim Entpacken gleich auf 24 kHz um. */
export function mp3ZuPcm24(): Mp3Dekoder {
  type Fenster = Window & { webkitOfflineAudioContext?: typeof OfflineAudioContext };
  let ctx: OfflineAudioContext | null = null;
  return async (mp3) => {
    if (!ctx) {
      const Ctor = window.OfflineAudioContext ?? (window as Fenster).webkitOfflineAudioContext;
      if (!Ctor) throw new Error('Dieser Browser kann den Ton nicht entpacken');
      ctx = new Ctor(1, 1, 24000);
    }
    const puffer = await ctx.decodeAudioData(mp3.slice(0));
    const links = puffer.getChannelData(0);
    const rechts = puffer.numberOfChannels > 1 ? puffer.getChannelData(1) : null;
    const aus = new Int16Array(puffer.length);
    for (let i = 0; i < aus.length; i++) {
      const v = rechts ? (links[i] + rechts[i]) / 2 : links[i];
      aus[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    }
    return aus.buffer;
  };
}

export function createKettenTonSimli(
  simli: LiveSimli,
  dekodiere: Mp3Dekoder,
  uhr: () => number = () => performance.now()
): KettenTon {
  /** Dauer der Stücke der laufenden Antwort, in der Reihenfolge, in der sie an Simli gingen. */
  let dauern: number[] = [];
  let inArbeit = 0;
  let durchgang = 0;
  let kette: Promise<void> = Promise.resolve();
  /** Simli meldet: Die Rolle ist zu hören. */
  let hoerbar = false;
  /** Ton ist an Simli gegangen, zu hören ist er noch nicht. */
  let unterwegs = false;
  /** Ende des gesendeten Tons, wenn er ab dem Senden ohne Verzug gespielt würde. */
  let gesendetBis = 0;
  let hoerbarSeit: number | null = null;
  let hoerbarSumme = 0;
  let waechter: ReturnType<typeof setTimeout> | null = null;
  let stoppt = false;
  let geschlossen = false;
  let gemeldet = false;
  let sprichtCb: (s: boolean) => void = () => {};
  let leerCb: () => void = () => {};

  const meldeSpricht = (s: boolean) => {
    if (gemeldet === s) return;
    gemeldet = s;
    sprichtCb(s);
  };
  const waechterAus = () => {
    if (waechter) clearTimeout(waechter);
    waechter = null;
  };
  const still = () => {
    if (hoerbarSeit != null) hoerbarSumme += uhr() - hoerbarSeit;
    hoerbarSeit = null;
    hoerbar = false;
  };
  const neueAntwort = () => {
    dauern = [];
    hoerbarSumme = 0;
    hoerbarSeit = hoerbar ? uhr() : null;
    gesendetBis = 0;
  };
  const pruefeLeer = () => {
    if (inArbeit > 0 || hoerbar || unterwegs || !dauern.length) return;
    // Alles gespielt: Die nächste Antwort zählt ihre Stücke wieder von vorn.
    waechterAus();
    neueAntwort();
    simli.answerDone();
    leerCb();
  };
  /** Simli meldet weder Beginn noch Ende: nach Spieldauer plus Frist gilt der Ton als gespielt. */
  const waechterAn = () => {
    waechterAus();
    waechter = setTimeout(
      () => {
        waechter = null;
        unterwegs = false;
        still();
        meldeSpricht(false);
        pruefeLeer();
      },
      Math.max(0, gesendetBis - uhr()) + SIMLI_FRIST_MS
    );
  };

  simli.onSpeaking((on) => {
    if (geschlossen || stoppt) return;
    if (on) {
      unterwegs = false;
      hoerbar = true;
      if (hoerbarSeit == null) hoerbarSeit = uhr();
      meldeSpricht(true);
      return;
    }
    still();
    // Das nächste Stück ist schon gesendet, aber noch nicht zu hören: Die Antwort läuft weiter.
    if (uhr() < gesendetBis - UNTERWEGS_MS) unterwegs = true;
    meldeSpricht(false);
    pruefeLeer();
  });

  return {
    entsperren() {
      /* Bild und Ton von Simli starten mit der Sitzung, im selben Klick. */
    },
    spiele(mp3) {
      if (geschlossen || !simli.aktiv()) return;
      const lauf = durchgang;
      inArbeit++;
      // Die Kette hält die Reihenfolge, auch wenn ein späteres Stück schneller entpackt ist.
      kette = kette
        .then(async () => {
          const pcm = await dekodiere(mp3);
          if (lauf !== durchgang || geschlossen || !simli.aktiv()) return;
          const ms = pcm.byteLength / 2 / 24;
          if (ms <= 0) return;
          if (!hoerbar) unterwegs = true;
          dauern.push(ms);
          gesendetBis = Math.max(uhr(), gesendetBis) + ms;
          waechterAn();
          simli.play(pcm);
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
      const gehoertMs = hoerbarSumme + (hoerbarSeit != null ? uhr() - hoerbarSeit : 0);
      const gehoert = gehoerteStueckeNachMs(dauern, gehoertMs);
      durchgang++;
      inArbeit = 0;
      kette = Promise.resolve();
      unterwegs = false;
      hoerbar = false;
      waechterAus();
      neueAntwort();
      // Simli meldet beim Verwerfen selbst „still“; das zählt hier nicht als Ende einer Antwort.
      stoppt = true;
      try {
        if (simli.aktiv()) simli.interrupt();
      } finally {
        stoppt = false;
      }
      meldeSpricht(false);
      return gehoert;
    },
    laeuft() {
      return inArbeit > 0 || hoerbar || unterwegs;
    },
    pausiere(on) {
      simli.setPaused(on);
    },
    onSpricht(cb) {
      sprichtCb = cb;
    },
    onLeer(cb) {
      leerCb = cb;
    },
    schliessen() {
      if (geschlossen) return;
      this.stopp();
      geschlossen = true;
    },
  };
}
