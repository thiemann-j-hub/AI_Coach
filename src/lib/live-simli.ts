/**
 * Avatar-Probe, zweiter Weg (Owner am 05.12.2026: „lass uns Simli als Alternative ausprobieren“): Browser-Seite.
 *
 * Der Sprachweg bleibt, wie er ist: Das Relais liefert den Ton der Rolle (PCM, 24 kHz). Statt ihn selbst abzuspielen,
 * reicht der Browser ihn an Simli weiter (PCM, 16 kHz) und bekommt ein lippensynchrones Video mit Ton zurück.
 *   - Die Sitzungskarte holt der Aufrufer bei unserem Server (`/api/simulation/live/simli`); der Schlüssel von Simli
 *     kommt nie in den Browser.
 *   - Simli spielt, was ankommt, der Reihe nach (auch wenn es schneller kommt als in Echtzeit). Beim Ins-Wort-Fallen
 *     wird der Rest verworfen (`ClearBuffer`), und das Relais erfährt wie im Tonweg, wie viel zu hören war (S31).
 *   - Das Paket von Simli wird erst geladen, wenn dieser Weg wirklich startet.
 * Bild und Ton hängen an zwei eigenen, kaum sichtbaren Elementen; das Video-Element der Sprechansicht bekommt
 * denselben Bildstrom, sobald es da ist. So kann die Sitzung schon vor der Sprechansicht entstehen, und die
 * Eröffnung der Rolle hat von Anfang an ein Gesicht.
 * Rein und getestet ist die Umrechnung des Tons (`pcm24zu16`). Den Rest prüft nur ein echter Browser mit Schlüssel.
 */

/** Simli empfiehlt Stücke von rund 6.000 Bytes (3.000 Abtastwerte, knapp 0,2 Sekunden). */
const STUECK_WERTE = 3000;
/** So lange darf der Aufbau bei Simli dauern, bevor das Gespräch ohne Gesicht beginnt. */
export const SIMLI_START_MAX_MS = 12_000;
/**
 * Simli meldet zwischen zwei Sätzen kurz „still“ (im Betrieb gemessen am 05.12.2026: 150 ms). Erst nach dieser Zeit
 * ohne neuen Ton gilt die Rolle als still; sonst flackert die Anzeige „spricht“.
 */
const STILLE_ENTPRELLT_MS = 350;
/** Nach dem Ende des Gesprächs spielt der Abschied noch aus; länger als das wartet niemand. */
const AUSSPIELEN_MAX_MS = 8000;

/**
 * PURE (getestet): Ton von 24 kHz auf 16 kHz umrechnen (aus je drei Werten werden zwei), mit einer leichten
 * Glättung gegen Zischen. Die Stücke des Relais sind beliebig lang; was nicht aufgeht, wartet auf das nächste Stück.
 * `flush()` gibt den Rest aus (Ende einer Antwort), `reset()` verwirft ihn (Ins-Wort-Fallen).
 */
export function pcm24zu16(): { push(ein: Int16Array): Int16Array; flush(): Int16Array; reset(): void } {
  let vor = 0;
  let rest: Int16Array = new Int16Array(0);
  const grenze = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v)));
  const rechne = (x: Int16Array): Int16Array => {
    // Für jedes Tripel ab i braucht es den Wert davor und den Wert danach (x[i + 3]).
    const tripel = x.length > 0 ? Math.floor((x.length - 1) / 3) : 0;
    const aus = new Int16Array(tripel * 2);
    let p = vor;
    for (let k = 0; k < tripel; k++) {
      const i = 3 * k;
      aus[2 * k] = grenze(0.25 * p + 0.5 * x[i] + 0.25 * x[i + 1]);
      aus[2 * k + 1] = grenze(0.125 * x[i] + 0.375 * x[i + 1] + 0.375 * x[i + 2] + 0.125 * x[i + 3]);
      p = x[i + 2];
    }
    vor = p;
    rest = x.slice(3 * tripel);
    return aus;
  };
  return {
    push(ein) {
      if (!ein.length) return new Int16Array(0);
      const x = new Int16Array(rest.length + ein.length);
      x.set(rest);
      x.set(ein, rest.length);
      return rechne(x);
    },
    flush() {
      if (!rest.length) return new Int16Array(0);
      // Mit Stille auffüllen, bis der Rest ein ganzes Tripel samt Folgewert ist.
      const x = new Int16Array(rest.length + ((3 - (rest.length % 3)) % 3) + 1);
      x.set(rest);
      const aus = rechne(x);
      rest = new Int16Array(0);
      vor = 0;
      return aus;
    },
    reset() {
      rest = new Int16Array(0);
      vor = 0;
    },
  };
}

/** Kann dieser Browser den Weg über Simli (WebRTC, Bildrückruf am Video)? */
export function liveSimliSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof RTCPeerConnection !== 'undefined' &&
    typeof HTMLVideoElement !== 'undefined' &&
    'requestVideoFrameCallback' in HTMLVideoElement.prototype
  );
}

export interface LiveSimli {
  /** Die Sitzung bei Simli steht (false nach ihrem Ende oder nach `close`). */
  aktiv(): boolean;
  /** Das Video-Element der Sprechansicht; null löst die Bindung. */
  attach(el: HTMLVideoElement | null): void;
  /** Ein Stück Ton der Rolle, wie es vom Relais kommt (PCM 16 Bit, 24 kHz, Mono). */
  play(pcm24k: ArrayBuffer): void;
  /** Ins Wort gefallen: sofort still. Rückgabe: so viele Millisekunden der laufenden Antwort waren zu hören (S31). */
  interrupt(): number;
  /** Die Antwort ist vollständig angekommen (der Rest des Tons geht hinaus). */
  answerDone(): void;
  setMuted(on: boolean): void;
  /** Coach-Pause: Bild und Ton halten an; danach geht es an der aktuellen Stelle weiter. */
  setPaused(on: boolean): void;
  /** Die Rolle beginnt oder beendet einen Redebeitrag (Meldung von Simli). */
  onSpeaking(fn: (on: boolean) => void): void;
  /** Simli hat die Sitzung beendet oder einen Fehler gemeldet: Das Gespräch läuft dann nur mit Ton weiter. */
  onEnde(fn: (grund: string) => void): void;
  /** Das Gespräch ist zu Ende: Der Abschied spielt noch aus, dann wird aufgeräumt. */
  finish(): Promise<void>;
  close(): void;
}

/**
 * Baut die Sitzung bei Simli auf und löst auf, sobald das erste Bild da ist. Wirft, wenn Simli in
 * `SIMLI_START_MAX_MS` nicht bereit ist; der Aufrufer macht dann ohne Gesicht weiter.
 */
export async function startLiveSimli(sessionToken: string, opts: { timeoutMs?: number } = {}): Promise<LiveSimli> {
  const { SimliClient, LogLevel } = await import('simli-client');

  // Eigene Elemente, kaum sichtbar, aber gezeichnet: Simli erkennt das erste Bild am Bildrückruf des Videos.
  const anker = document.createElement('div');
  anker.setAttribute('aria-hidden', 'true');
  anker.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none';
  const bild = document.createElement('video');
  bild.autoplay = true;
  bild.playsInline = true;
  bild.muted = true;
  bild.style.cssText = 'width:2px;height:2px';
  const ton = document.createElement('audio');
  ton.autoplay = true;
  anker.append(bild, ton);
  document.body.appendChild(anker);

  const client = new SimliClient(sessionToken, bild, ton, null, LogLevel.ERROR, 'livekit');
  const umrechner = pcm24zu16();
  let offen = false;
  let zu = false;
  let sichtbar: HTMLVideoElement | null = null;
  let sprichtHoerer: ((on: boolean) => void) | null = null;
  let endeHoerer: ((grund: string) => void) | null = null;
  let spricht = false;
  // S31: Zählung der laufenden Antwort.
  let antwortLaeuft = false;
  let antwortGesendetMs = 0;
  let antwortHoerbarSeit: number | null = null;
  let zuletztGesendetAt = 0;
  let stilleWarter: (() => void) | null = null;
  let stilleTimer: ReturnType<typeof setTimeout> | null = null;
  let gemeldetSpricht = false;
  const melde = (on: boolean) => {
    if (gemeldetSpricht === on) return;
    gemeldetSpricht = on;
    sprichtHoerer?.(on);
  };

  const spiegeln = () => {
    if (!sichtbar) return;
    try {
      if (sichtbar.srcObject !== bild.srcObject) sichtbar.srcObject = bild.srcObject;
      sichtbar.muted = true; // der Ton kommt aus dem eigenen Ton-Element
      void sichtbar.play().catch(() => {});
    } catch {
      /* das Element ist gerade nicht bereit */
    }
  };
  const loesen = () => {
    if (!sichtbar) return;
    try {
      if (sichtbar.srcObject && sichtbar.srcObject === bild.srcObject) sichtbar.srcObject = null;
    } catch {
      /* egal */
    }
    sichtbar = null;
  };
  const aufraeumen = () => {
    if (zu) return;
    zu = true;
    offen = false;
    if (stilleTimer) clearTimeout(stilleTimer);
    stilleTimer = null;
    loesen();
    try {
      anker.remove();
    } catch {
      /* egal */
    }
    stilleWarter?.();
  };
  const beendet = (grund: string) => {
    if (zu) return;
    const war = offen;
    aufraeumen();
    if (war) endeHoerer?.(grund);
  };

  client.on('speaking', () => {
    if (stilleTimer) clearTimeout(stilleTimer);
    stilleTimer = null;
    spricht = true;
    if (antwortLaeuft && antwortHoerbarSeit == null) antwortHoerbarSeit = performance.now();
    melde(true);
  });
  client.on('silent', () => {
    spricht = false;
    if (stilleTimer) clearTimeout(stilleTimer);
    stilleTimer = setTimeout(() => {
      stilleTimer = null;
      if (spricht) return;
      melde(false);
      stilleWarter?.();
    }, STILLE_ENTPRELLT_MS);
  });
  client.on('stop', () => beendet('stop'));
  client.on('error', (detail) => beendet(`fehler: ${String(detail).slice(0, 80)}`));

  const frist = opts.timeoutMs ?? SIMLI_START_MAX_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      client.start(),
      new Promise<void>((resolve, reject) => {
        timer = setTimeout(() => {
          // Das Bild läuft schon, nur der Bildrückruf blieb aus (verdecktes Fenster): Das zählt als gestartet.
          if (bild.videoWidth > 0) resolve();
          else reject(new Error('Simli war nicht rechtzeitig bereit'));
        }, frist);
      }),
    ]);
  } catch (e) {
    aufraeumen();
    void client.stop().catch(() => {});
    throw e instanceof Error ? e : new Error(String(e));
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (zu) throw new Error('Simli hat die Sitzung beim Aufbau beendet');
  offen = true;
  spiegeln();

  const senden = (werte: Int16Array) => {
    if (!offen || !werte.length) return;
    try {
      for (let i = 0; i < werte.length; i += STUECK_WERTE) {
        const teil = werte.subarray(i, Math.min(werte.length, i + STUECK_WERTE));
        client.sendAudioData(new Uint8Array(teil.buffer, teil.byteOffset, teil.byteLength));
      }
      antwortGesendetMs += werte.length / 16;
      zuletztGesendetAt = performance.now();
    } catch {
      beendet('senden');
    }
  };

  return {
    aktiv: () => offen,
    attach(el) {
      if (el === sichtbar) return;
      loesen();
      sichtbar = el;
      if (offen) spiegeln();
    },
    play(pcm24k) {
      if (!offen) return;
      if (!antwortLaeuft) {
        antwortLaeuft = true;
        antwortGesendetMs = 0;
        antwortHoerbarSeit = spricht ? performance.now() : null;
      }
      senden(umrechner.push(new Int16Array(pcm24k, 0, Math.floor(pcm24k.byteLength / 2))));
    },
    interrupt() {
      if (!offen) return 0;
      const gehoert = antwortLaeuft && antwortHoerbarSeit != null ? Math.min(antwortGesendetMs, performance.now() - antwortHoerbarSeit) : 0;
      try {
        client.ClearBuffer();
      } catch {
        /* die Verbindung schließt gerade */
      }
      umrechner.reset();
      antwortLaeuft = false;
      antwortGesendetMs = 0;
      antwortHoerbarSeit = null;
      // Die Anzeige wartet nicht auf die Meldung von Simli: Die Rolle ist ab jetzt still.
      if (stilleTimer) clearTimeout(stilleTimer);
      stilleTimer = null;
      melde(false);
      return Math.max(0, Math.round(gehoert));
    },
    answerDone() {
      if (!offen) return;
      senden(umrechner.flush());
      // Die nächste Antwort zählt neu; diese spielt bei Simli noch zu Ende.
      antwortLaeuft = false;
    },
    setMuted(on) {
      ton.muted = on;
    },
    setPaused(on) {
      for (const m of [bild, ton, sichtbar]) {
        if (!m) continue;
        try {
          if (on) m.pause();
          else void m.play().catch(() => {});
        } catch {
          /* egal */
        }
      }
    },
    onSpeaking(fn) {
      sprichtHoerer = fn;
    },
    onEnde(fn) {
      endeHoerer = fn;
    },
    async finish() {
      if (zu) return;
      senden(umrechner.flush());
      // Auf das Ende des letzten Redebeitrags warten (Meldung „silent“), höchstens ein paar Sekunden.
      await new Promise<void>((resolve) => {
        const fertig = () => {
          clearTimeout(t);
          stilleWarter = null;
          resolve();
        };
        // Lang gewartet wird nur, wenn die Rolle noch spricht oder gerade erst Ton hinausging.
        const t = setTimeout(fertig, spricht || performance.now() - zuletztGesendetAt < 1500 ? AUSSPIELEN_MAX_MS : 300);
        stilleWarter = fertig;
      });
      endeHoerer = null;
      aufraeumen();
      void client.stop().catch(() => {});
    },
    close() {
      if (zu) return;
      endeHoerer = null;
      aufraeumen();
      void client.stop().catch(() => {});
    },
  };
}
