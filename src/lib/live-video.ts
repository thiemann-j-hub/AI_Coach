/**
 * Avatar-Probe (Nordskills-Auswertung, Schritt 5, Owner-Ja am 05.12.2026): Browser-Seite des bewegten Gesichts.
 *
 * Das Relais reicht im Avatar-Modus statt Ton die Stücke eines MP4-Stroms durch (Bild 704 x 1280 mit 24 Bildern je
 * Sekunde, dazu der Ton der Rolle; gemessen am 05.12.2026: rund 45 Stücke und 1 MB je Sekunde, ein Schlüsselbild je
 * halbe Sekunde). Dieser Spieler hängt die Stücke an ein `<video>` (Media Source Extensions):
 *   - Das erste Stück jeder Verbindung ist das Kopfstück (ftyp, moov). Es wird gemerkt: Hängt der Browser das Video
 *     neu ein, beginnt der Strom wieder damit.
 *   - Reihenfolge-Modus („sequence“): Wechselt das Relais die Verbindung zur KI, beginnen die Zeitmarken wieder bei
 *     null; der Browser hängt den neuen Strom hinten an, statt ihn hinter die Abspielstelle zu legen.
 *   - Gespielt wird an der Kante: kleiner Rückstand wird mit etwas höherem Tempo aufgeholt, großer übersprungen.
 *   - Altes wird laufend aus dem Puffer geräumt (15 Minuten Gespräch wären sonst rund 900 MB).
 * Die Entscheidungen (`istVideoKopf`, `videoNachfuehren`) sind rein und getestet; den Rest prüft nur ein echter Browser.
 */

/** H.264 Baseline 3.1 und AAC LC, wie Googles Live Avatar sie liefert (Kopfstück gelesen am 05.12.2026). */
export const LIVE_VIDEO_MIME = 'video/mp4; codecs="avc1.42c01f, mp4a.40.2"';

/** So viel bleibt hinter der Abspielstelle im Puffer. */
const BEHALTEN_S = 8;
/** Ab diesem Rückstand zur Kante wird mit etwas höherem Tempo aufgeholt. */
export const VIDEO_AUFHOLEN_S = 0.8;
/** Ab diesem Rückstand wird gesprungen. */
export const VIDEO_SPRUNG_S = 3;
/** Nach einem Sprung bleibt dieser Abstand zur Kante, damit das Bild nicht sofort wieder wartet. */
export const VIDEO_KANTE_S = 0.25;
/** Stücke, die vor dem Einhängen des Videos ankommen, warten höchstens bis zu dieser Menge. */
const WARTESCHLANGE_MAX_BYTES = 30_000_000;

type MediaSourceKlasse = { new (): MediaSource; isTypeSupported(type: string): boolean };

/** iPhone und iPad kennen nur die verwaltete Fassung (`ManagedMediaSource`, ab iOS 17.1). */
function mediaSourceKlasse(): MediaSourceKlasse | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { ManagedMediaSource?: MediaSourceKlasse; MediaSource?: MediaSourceKlasse };
  return w.ManagedMediaSource ?? w.MediaSource ?? null;
}

/** Kann dieser Browser den Videostrom spielen? Wenn nicht, bittet der Client gar nicht erst um das Gesicht. */
export function liveVideoSupported(): boolean {
  try {
    return mediaSourceKlasse()?.isTypeSupported(LIVE_VIDEO_MIME) === true;
  } catch {
    return false;
  }
}

/** PURE (getestet): Beginnt das Stück mit dem Kopf eines MP4-Stroms (Kasten „ftyp“)? */
export function istVideoKopf(b: Uint8Array): boolean {
  return b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
}

/**
 * PURE (getestet): Wohin mit der Abspielstelle? `bereiche` sind die gepufferten Zeitspannen, aufsteigend.
 *   - Steht die Stelle vor dem Puffer oder in einer Lücke, geht es an den Anfang der nächsten Spanne.
 *   - Liegt sie weit hinter der Kante, springt sie kurz davor.
 *   - Bei kleinem Rückstand läuft das Bild etwas schneller, bis es wieder an der Kante ist.
 *   - `steht`: Die Stelle hat sich seit dem letzten Takt nicht bewegt, obwohl gespielt werden soll. Nach einem
 *     Verbindungswechsel fehlen dem Bild die Stücke bis zum nächsten Schlüsselbild (höchstens eine halbe Sekunde);
 *     der Browser bleibt dann kurz vor dem Ende der Spanne stehen (lokale Probe am 05.12.2026: 3,5 Sekunden, bis
 *     die Sprungregel griff). Dann geht es sofort an den Anfang der nächsten Spanne.
 */
export function videoNachfuehren(p: { zeit: number; bereiche: ReadonlyArray<readonly [number, number]>; steht?: boolean }): { sprung: number | null; tempo: number } {
  const { zeit, bereiche } = p;
  if (!bereiche.length) return { sprung: null, tempo: 1 };
  const [letzterStart, kante] = bereiche[bereiche.length - 1];
  const ziel = Math.max(letzterStart, kante - VIDEO_KANTE_S);
  if (kante - zeit > VIDEO_SPRUNG_S) return { sprung: ziel, tempo: 1 };
  const naechste = bereiche.find(([a]) => a > zeit + 0.001);
  const drin = bereiche.find(([a, e]) => zeit >= a - 0.01 && zeit < e - 0.03);
  if (!drin) {
    // Vor dem Puffer, in einer Lücke oder am Ende einer Spanne, hinter der eine weitere liegt.
    // Ohne nächste Spanne steht die Stelle an der Kante und wartet auf das nächste Stück.
    return { sprung: naechste ? naechste[0] : null, tempo: 1 };
  }
  if (p.steht) {
    // Kurz vor einer Lücke hängen geblieben: hinüber. Mitten in der letzten Spanne hängen geblieben: an die Kante.
    if (naechste && drin[1] - zeit < 0.5) return { sprung: naechste[0], tempo: 1 };
    if (!naechste && kante - zeit > VIDEO_AUFHOLEN_S) return { sprung: ziel, tempo: 1 };
  }
  return { sprung: null, tempo: kante - zeit > VIDEO_AUFHOLEN_S ? 1.08 : 1 };
}

export interface LiveVideoStand {
  angehaengt: boolean;
  quelle: string;
  wartendBytes: number;
  angenommenBytes: number;
  gepuffertBisS: number;
  zeitS: number;
  breite: number;
  hoehe: number;
}

export interface LiveVideo {
  /** Das Video-Element der Sprechansicht; bis es da ist, warten die Stücke. null löst die Bindung. */
  attach(el: HTMLVideoElement | null): void;
  /** Ein Stück des Stroms, wie es vom Relais kommt. */
  append(mp4: ArrayBuffer): void;
  /** Ton der Rolle aus (der Ton steckt im Video). */
  setMuted(on: boolean): void;
  /** Coach-Pause: Das Bild bleibt stehen; danach geht es an der Kante weiter. */
  setPaused(on: boolean): void;
  /** Der Browser kann den Strom nicht spielen: Der Client verbindet dann ohne Gesicht neu. Höchstens einmal. */
  onFehler(fn: (grund: string) => void): void;
  /** Die Verbindung ist zu: was schon im Puffer liegt (der Abschied), spielt noch aus, dann wird aufgeräumt. */
  finish(): void;
  close(): void;
  stand(): LiveVideoStand;
}

export function createLiveVideo(): LiveVideo {
  const Klasse = mediaSourceKlasse();
  if (!Klasse) throw new Error('Dieser Browser kann keinen Videostrom spielen.');
  const ms = new Klasse();
  const url = URL.createObjectURL(ms);

  let sb: SourceBuffer | null = null;
  let el: HTMLVideoElement | null = null;
  let kopf: Uint8Array | null = null;
  let warteschlange: Uint8Array[] = [];
  let wartendBytes = 0;
  let angenommenBytes = 0;
  let zu = false;
  let fertig = false;
  let stumm = false;
  let pausiert = false;
  let platzFehler = 0;
  let fehlerHoerer: ((grund: string) => void) | null = null;
  let gemeldet = false;
  let letztesRaeumen = 0;

  const melde = (grund: string) => {
    if (gemeldet || zu || fertig) return;
    gemeldet = true;
    fehlerHoerer?.(grund);
  };

  const bereiche = (): Array<[number, number]> => {
    if (!el) return [];
    const b = el.buffered;
    const r: Array<[number, number]> = [];
    for (let i = 0; i < b.length; i++) r.push([b.start(i), b.end(i)]);
    return r;
  };

  const raeumen = (dringend: boolean): boolean => {
    if (!sb || sb.updating || !el || ms.readyState !== 'open') return false;
    const b = sb.buffered;
    if (!b.length) return false;
    const bis = el.currentTime - (dringend ? 2 : BEHALTEN_S);
    if (bis - b.start(0) < 1) return false;
    try {
      sb.remove(b.start(0), bis);
      return true;
    } catch {
      return false;
    }
  };

  const pumpe = () => {
    if (zu || !sb || sb.updating || ms.readyState !== 'open') return;
    if (!warteschlange.length) {
      if (fertig) {
        try {
          ms.endOfStream();
        } catch {
          /* schon beendet */
        }
      } else if (Date.now() - letztesRaeumen > 4000) {
        letztesRaeumen = Date.now();
        raeumen(false);
      }
      return;
    }
    // Alles Wartende in einem Zug anhängen: rund 45 Stücke je Sekunde einzeln wären 45 Anhänge-Vorgänge.
    const gesamt = warteschlange.length === 1 ? warteschlange[0] : new Uint8Array(wartendBytes);
    if (warteschlange.length > 1) {
      let off = 0;
      for (const s of warteschlange) {
        gesamt.set(s, off);
        off += s.length;
      }
    }
    warteschlange = [];
    wartendBytes = 0;
    try {
      sb.appendBuffer(gesamt as BufferSource);
      angenommenBytes += gesamt.length;
      platzFehler = 0;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError' && platzFehler < 3) {
        // Der Puffer ist voll: Platz schaffen und dasselbe Stück noch einmal versuchen (läuft über `updateend`).
        platzFehler += 1;
        warteschlange = [gesamt];
        wartendBytes = gesamt.length;
        if (!raeumen(true)) setTimeout(pumpe, 250);
      } else {
        melde('anhaengen');
      }
    }
  };

  const beimOeffnen = () => {
    if (zu) return;
    try {
      sb = ms.addSourceBuffer(LIVE_VIDEO_MIME);
      sb.mode = 'sequence';
    } catch {
      melde('format');
      return;
    }
    sb.addEventListener('updateend', pumpe);
    sb.addEventListener('error', () => melde('puffer'));
    // Neu eingehängt (das Video-Element wurde ersetzt): Der Strom beginnt wieder mit dem Kopfstück.
    if (kopf && !(warteschlange[0] && istVideoKopf(warteschlange[0]))) {
      warteschlange.unshift(kopf);
      wartendBytes += kopf.length;
    }
    pumpe();
  };
  ms.addEventListener('sourceopen', beimOeffnen);

  const spielen = () => {
    if (!el || pausiert || zu) return;
    void el.play().catch(() => {
      /* ohne Klick erlaubt der Browser das Abspielen nicht; der nächste Takt versucht es wieder */
    });
  };

  let zeitVorher = -1;
  const takt = setInterval(() => {
    if (zu || !el || pausiert) return;
    if (!fertig) {
      const zeit = el.currentTime;
      const d = videoNachfuehren({ zeit, bereiche: bereiche(), steht: !el.paused && zeit === zeitVorher });
      zeitVorher = zeit;
      try {
        if (d.sprung != null) el.currentTime = d.sprung;
        if (el.playbackRate !== d.tempo) el.playbackRate = d.tempo;
      } catch {
        /* das Element ist gerade nicht bereit */
      }
    }
    if (el.paused) spielen();
  }, 400);

  const beiVideoFehler = () => melde('video');

  const loesen = () => {
    if (!el) return;
    el.removeEventListener('error', beiVideoFehler);
    try {
      // Nur aufräumen, was noch uns gehört: Ein neuerer Spieler kann dasselbe Element schon übernommen haben.
      if (el.src === url) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
    } catch {
      /* egal */
    }
    el = null;
    sb = null;
  };

  const close = () => {
    if (zu) return;
    zu = true;
    clearInterval(takt);
    warteschlange = [];
    wartendBytes = 0;
    loesen();
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* egal */
    }
  };

  return {
    attach(neu) {
      if (zu || neu === el) return;
      loesen();
      if (!neu) return;
      el = neu;
      neu.muted = stumm;
      // Verwaltete Fassung (iPhone): ohne diese Angabe öffnet die Quelle nicht.
      (neu as HTMLVideoElement & { disableRemotePlayback?: boolean }).disableRemotePlayback = true;
      neu.addEventListener('error', beiVideoFehler);
      neu.src = url;
      spielen();
    },
    append(mp4) {
      if (zu || fertig) return;
      const stueck = new Uint8Array(mp4);
      if (!stueck.length) return;
      if (istVideoKopf(stueck)) kopf = stueck;
      if (wartendBytes + stueck.length > WARTESCHLANGE_MAX_BYTES) {
        // Kein Video-Element oder der Puffer nimmt nichts an: Altes fallen lassen, mit dem Kopfstück neu beginnen.
        warteschlange = kopf && kopf !== stueck ? [kopf] : [];
        wartendBytes = warteschlange.reduce((a, s) => a + s.length, 0);
      }
      warteschlange.push(stueck);
      wartendBytes += stueck.length;
      pumpe();
    },
    setMuted(on) {
      stumm = on;
      if (el) el.muted = on;
    },
    setPaused(on) {
      pausiert = on;
      if (!el) return;
      if (on) {
        el.pause();
        return;
      }
      // Weiter an der Kante: Was die Rolle in der Pause sagte, steht in der Mitschrift.
      const b = bereiche();
      if (b.length) {
        try {
          el.currentTime = Math.max(b[b.length - 1][0], b[b.length - 1][1] - VIDEO_KANTE_S);
        } catch {
          /* egal */
        }
      }
      spielen();
    },
    onFehler(fn) {
      fehlerHoerer = fn;
    },
    finish() {
      if (zu || fertig) return;
      fertig = true;
      pumpe();
      const ende = () => close();
      el?.addEventListener('ended', ende, { once: true });
      setTimeout(ende, 4000);
    },
    close,
    stand() {
      const b = bereiche();
      return {
        angehaengt: Boolean(el),
        quelle: ms.readyState,
        wartendBytes,
        angenommenBytes,
        gepuffertBisS: b.length ? b[b.length - 1][1] : 0,
        zeitS: el?.currentTime ?? 0,
        breite: el?.videoWidth ?? 0,
        hoehe: el?.videoHeight ?? 0,
      };
    },
  };
}
