'use client';

/**
 * Sprachgespräch mit der Rolle (Sprachmodus Live, N4-231): Karte holen, Verbindung öffnen, Mikrofon streamen,
 * Ton der Rolle abspielen, einmal still neu verbinden, Zustände für die Sprechansicht.
 *
 * Paket 4, C25 (12.11.2026): aus SimulationClient herausgelöst. Verhalten aus Paket 1 unverändert:
 *   - C11: Die Sperre gegen den Doppelklick gilt ab dem Klick; läuft ein Aufbau, eine Verbindung oder ein
 *     Neuversuch, gibt es keine zweite.
 *   - C12: `stop()` und der Abbau der Seite beenden alles (Verbindung, Mikrofon, Ton, Neuverbinden-Timer).
 *   - C10: Je Grund ein Satz oder ein Banner (src/lib/simulation/live-failure.ts); neu verbunden wird nur beim
 *     Abriss ohne Grund, einmal und nur, solange das Gespräch gewollt ist.
 * Neu in Paket 4 (WELLE3-SPRECHEN.md):
 *   - C30: Der Tonweg entsteht im Klick (`vorbereiten()`), nicht mehr nach dem Abruf der Karte.
 *   - S2: Der Mikrofon-Check öffnet das Mikrofon an genau diesem Tonweg; das Gespräch nutzt den Strom weiter.
 *     Auch beim Neuverbinden bleibt das Mikrofon offen.
 *   - S1: `start({ eroeffnung: true })` bittet die Rolle, hörbar zu eröffnen (einmal je Lauf).
 *   - S4: `spricht` und `denkt` für den Zustand am Porträt. S6: stumm ohne Auflegen. C13: Pause.
 *   - S31: Nach einer Unterbrechung erfährt das Relais, wie viel der Antwort zu hören war.
 *   - C15: `reconnecting` / `reconnected` des Relais zeigen den Hinweis; das Mikrofon bleibt an.
 * Avatar-Probe (05.12.2026, nur Betreiber-Konten): Mit `avatar` bittet die Karte um das bewegte Gesicht. Meldet das
 * Relais `ready.avatar`, sind die Binär-Frames Video mit Ton; sie gehen an den Videospieler (src/lib/live-video.ts)
 * statt an den Tonweg. Das Mikrofon läuft weiter über den Tonweg. Kann der Browser das Video nicht spielen, verbindet
 * der Client einmal still ohne Gesicht neu.
 * Zweiter Weg (Owner am 05.12.2026, Simli): Die Verbindung zum Relais bleibt eine gewöhnliche mit Ton. Neben dem
 * Abruf der Karte entsteht eine Sitzung bei Simli (src/lib/live-simli.ts); der Ton der Rolle geht dann dorthin statt
 * an den eigenen Tonweg, und Simli liefert Bild und Ton zurück. Scheitert Simli oder endet seine Sitzung, läuft das
 * Gespräch ohne Gesicht mit dem Ton des Relais weiter.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { authFetch } from '@/lib/api-client';
import { createLiveAudio, liveAudioSupported, type LiveAudio } from '@/lib/live-audio';
import { openLiveConnection, type LiveConnection, type LiveTurn } from '@/lib/live-client';
import { liveSimliSupported, startLiveSimli, type LiveSimli } from '@/lib/live-simli';
import { createLiveVideo, liveVideoSupported, type LiveVideo } from '@/lib/live-video';
import type { ApiFailureBody } from '@/lib/simulation/api-failure';
import { decideLiveEnd, type LiveEndCause, type VoiceMessage } from '@/lib/simulation/live-failure';

/** Avatar-Probe: der gewünschte Weg zum bewegten Gesicht (null = keins). */
export type AvatarWahl = 'google' | 'simli' | null;

/** Statuszeile im Sprachgespräch: Stille-Vorwarnung, Verbindung kurz weg, wieder da. */
export type LiveHinweis = { kind: 'idle' | 'reconnecting' | 'reconnected'; seconds?: number } | null;

export interface LiveGespraechOptions {
  /** Der Lauf des Gesprächs. Direkt nach dem Start kennt ihn erst `start({ simId })`. */
  simId: string | null;
  /** Avatar-Probe: Das bewegte Gesicht ist gewünscht, auf diesem Weg (der Server entscheidet, ob das Konto es bekommt). */
  avatar?: AvatarWahl;
  /** Ein Zug ist gespeichert (eigener Beitrag, Antwort der Rolle oder beides). */
  onTurn(turn: LiveTurn): void;
  /** Die Rolle hat das Gespräch beendet (Grund in der Autorensprache, Art). */
  onEnded(p: { grund: string; ergebnis: string }): void;
  /** Die Verbindung endete mit „Zeit um“ oder „Rolle hat beendet“: Banner statt Satz. */
  onBanner(art: 'timeUp' | 'ended'): void;
  /** Das Relais ist bereit; `pausedMs` und `pauseSince` sind die Pausen des Laufs, wie der Server sie kennt. */
  onReady?(p: { pausedMs?: number; pauseSince?: string | null }): void;
  /** Ein Satz für die Person; null räumt eine ältere Meldung weg. */
  onError(text: string | null): void;
  /** Das Unternehmen verlangt die Einwilligung „Sprachaufnahme“ (W5-4). */
  onConsent(url: string): void;
  /** Fehlerantwort der Karten-Route mit eigenem Satz oder Banner (Lauf zu, Limit). */
  onApiFailure(res: Response, body: ApiFailureBody | null): void;
  /** Sprechen geht für diesen Lauf gerade nicht (Schalter aus, nicht eingerichtet, Netz). */
  onUnavailable(): void;
  voiceText(m: VoiceMessage): string;
  texte: { genericError: string; voiceLost: string };
}

export interface LiveGespraech {
  state: 'off' | 'connecting' | 'on';
  /** Start oder Neuversuch läuft: Der Mikrofon-Knopf ist gesperrt. */
  busy: boolean;
  /** Mitlaufende Mitschrift des laufenden Zugs. */
  you: string;
  persona: string;
  hinweis: LiveHinweis;
  /** Mikrofon stumm geschaltet (die Verbindung bleibt). */
  stumm: boolean;
  /** Ton der Rolle aus. */
  tonAus: boolean;
  /** Ton der Rolle läuft gerade. */
  spricht: boolean;
  /** Die Antwort entsteht, oder die Rolle eröffnet gleich. */
  denkt: boolean;
  /** Avatar-Probe: Diese Verbindung liefert das bewegte Gesicht; die Sprechansicht zeigt das Video statt des Porträts. */
  avatarAktiv: boolean;
  /** Avatar-Probe: Bildformat des Gesichts: hochkant (erster Weg) oder quadratisch (Simli). */
  avatarForm: 'hoch' | 'quadrat';
  /** Avatar-Probe: Das Video-Element der Sprechansicht (als `ref` übergeben). */
  videoElement(el: HTMLVideoElement | null): void;
  /** Im Klick aufrufen (C30): legt den Tonweg an oder setzt ihn fort. null, wenn der Browser keinen Live-Ton kann. */
  vorbereiten(): LiveAudio | null;
  /**
   * `simId`: nur direkt nach dem Start nötig, solange die Seite den neuen Lauf noch nicht gezeichnet hat.
   * `avatar` (Avatar-Probe): Wunsch für diese und die folgenden Verbindungen, wenn er im selben Klick gewechselt hat.
   * `eroeffnungsText` (Sprechweg „Kette“, 06.12.2026): der erste Satz der Rolle, den die Kette hörbar macht; das
   * Live-Modell braucht ihn nicht.
   */
  start(o?: { eroeffnung?: boolean; simId?: string; avatar?: AvatarWahl; eroeffnungsText?: string }): Promise<void>;
  stop(): void;
  setStumm(on: boolean): void;
  setTonAus(on: boolean): void;
  /** Coach-Pause: Relais und Mikrofon halten an, die Antwort der Rolle bleibt stehen. */
  pause(on: boolean): void;
}

export function useLiveGespraech(options: LiveGespraechOptions): LiveGespraech {
  const opts = useRef(options);
  opts.current = options;
  /** Avatar-Probe: Wunsch nach dem bewegten Gesicht; folgt der Option und kann im Klick über `start` gesetzt werden. */
  const avatarWunschRef = useRef<AvatarWahl>(options.avatar ?? null);
  avatarWunschRef.current = options.avatar ?? null;

  const connRef = useRef<LiveConnection | null>(null);
  const audioRef = useRef<LiveAudio | null>(null);
  /** Avatar-Probe: Videospieler der tragenden Verbindung und das Video-Element der Sprechansicht. */
  const videoRef = useRef<LiveVideo | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  /** Der Browser konnte das Video nicht spielen: In dieser Sitzung wird nicht noch einmal um das Gesicht gebeten. */
  const avatarGescheitertRef = useRef(false);
  /** Zweiter Weg: die Sitzung bei Simli (bleibt über ein stilles Neuverbinden zum Relais hinweg bestehen). */
  const simliRef = useRef<LiveSimli | null>(null);
  /** Simli war nicht bereit oder hat die Sitzung beendet: Bis zum nächsten eigenen Start bleibt es beim Ton. */
  const simliGescheitertRef = useRef(false);
  /** Das Gespräch ist gewollt: Nur dann wird nach einem Abriss neu verbunden. */
  const wantRef = useRef(false);
  /** Der Lauf dieser Sprechsitzung (bleibt für das Neuverbinden stehen). */
  const laufRef = useRef<string | null>(null);
  const startingRef = useRef(false);
  const retryRef = useRef(0);
  // Paket 1, C12: Der Neuverbinden-Timer wird gemerkt, damit `stop()` und der Abbau ihn löschen.
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hinweisTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stummRef = useRef(false);
  const tonAusRef = useRef(false);
  const pausiertRef = useRef(false);
  /** Lauf, in dem die Rolle schon hörbar eröffnet hat: Die Eröffnung wird je Lauf nur einmal erbeten. */
  const eroeffnetRef = useRef<string | null>(null);

  const [state, setState] = useState<'off' | 'connecting' | 'on'>('off');
  const [busy, setBusy] = useState(false);
  const [you, setYou] = useState('');
  const [persona, setPersona] = useState('');
  const [hinweis, setHinweis] = useState<LiveHinweis>(null);
  const [stumm, setStummState] = useState(false);
  const [tonAus, setTonAusState] = useState(false);
  const [spricht, setSpricht] = useState(false);
  const [denkt, setDenkt] = useState(false);
  const [avatarAktiv, setAvatarAktiv] = useState(false);
  const [avatarForm, setAvatarForm] = useState<'hoch' | 'quadrat'>('hoch');

  const videoElement = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
    videoRef.current?.attach(el);
    simliRef.current?.attach(el);
  }, []);

  /** Zweiter Weg: Sitzungskarte von unserem Server holen und die Sitzung bei Simli aufbauen. null = ohne Gesicht weiter. */
  const simliStarten = useCallback(async (simId: string): Promise<LiveSimli | null> => {
    if (!liveSimliSupported()) return null;
    try {
      const res = await authFetch('/api/simulation/live/simli', { method: 'POST', body: JSON.stringify({ simId }) });
      const j = (await res.json().catch(() => null)) as { ok?: boolean; sessionToken?: string } | null;
      if (!res.ok || !j?.ok || !j.sessionToken) return null;
      return await startLiveSimli(j.sessionToken);
    } catch {
      return null;
    }
  }, []);

  const vorbereiten = useCallback((): LiveAudio | null => {
    if (!liveAudioSupported()) return null;
    let a = audioRef.current;
    if (!a) {
      try {
        a = createLiveAudio();
      } catch {
        // Der Browser legt keinen Tonweg an (zu viele offene, gesperrt): Sprechen geht dann nicht.
        return null;
      }
      a.onSpeaking((laeuft) => {
        setSpricht(laeuft);
        if (laeuft) setDenkt(false);
      });
      a.setMicMuted(stummRef.current);
      a.setOutputMuted(tonAusRef.current);
      audioRef.current = a;
    }
    a.unlock();
    return a;
  }, []);

  const zeigeWiederDa = useCallback(() => {
    setHinweis({ kind: 'reconnected' });
    if (hinweisTimerRef.current) clearTimeout(hinweisTimerRef.current);
    hinweisTimerRef.current = setTimeout(() => {
      hinweisTimerRef.current = null;
      setHinweis((n) => (n?.kind === 'reconnected' ? null : n));
    }, 3000);
  }, []);

  /**
   * Karte holen und verbinden. false = Sprechen geht für diesen Lauf nicht (404 LIVE_OFF, 503, Netz).
   * true = die Verbindung baut sich auf — oder der Grund steht schon da (Einwilligung fehlt, KI aus, Lauf zu, Limit).
   */
  const verbindenRef = useRef<(eroeffnung: boolean) => Promise<boolean>>(async () => false);
  verbindenRef.current = async (eroeffnung: boolean): Promise<boolean> => {
    const simId = laufRef.current;
    if (!simId || !liveAudioSupported()) return false;
    // Paket 1, C11 (12.11.2026): Die Sperre gilt ab dem Klick, nicht erst nach dem Abruf der Karte.
    if (connRef.current || startingRef.current) return true;
    startingRef.current = true;
    setBusy(true);
    setState('connecting');
    // Avatar-Probe: der Weg dieser Verbindung. Simli startet neben dem Abruf der Karte, damit schon die Eröffnung
    // der Rolle ein Gesicht hat; eine laufende Sitzung (stilles Neuverbinden) wird weiter genutzt.
    const weg: AvatarWahl = avatarWunschRef.current;
    let simliLauf: Promise<LiveSimli | null> | null =
      weg === 'simli' && !simliGescheitertRef.current && !simliRef.current?.aktiv() ? simliStarten(simId) : null;
    const simliUebernehmen = (s: LiveSimli) => {
      if (!wantRef.current) {
        s.close();
        return;
      }
      s.onSpeaking((on) => {
        setSpricht(on);
        if (on) setDenkt(false);
      });
      // Simli hat die Sitzung beendet: Das Gespräch läuft mit dem Ton des Relais weiter.
      s.onEnde(() => {
        if (simliRef.current !== s) return;
        simliRef.current = null;
        simliGescheitertRef.current = true;
        setAvatarAktiv(false);
        setSpricht(false);
      });
      s.setMuted(tonAusRef.current);
      s.setPaused(pausiertRef.current);
      s.attach(videoElRef.current);
      simliRef.current?.close();
      simliRef.current = s;
      setAvatarForm('quadrat');
      setAvatarAktiv(true);
    };
    const aus = () => {
      wantRef.current = false;
      const a = audioRef.current;
      audioRef.current = null;
      a?.close();
      void simliLauf?.then((s) => s?.close());
      const s0 = simliRef.current;
      simliRef.current = null;
      s0?.close();
      if (s0 || simliLauf) setAvatarAktiv(false);
      setState('off');
      setDenkt(false);
    };
    let karte: { ticket: string; path: string } | null = null;
    try {
      const res = await authFetch('/api/simulation/live/ticket', {
        method: 'POST',
        // Avatar-Probe: Der Wunsch geht nur mit, wenn dieser Browser das Video auch spielen kann.
        body: JSON.stringify(weg === 'google' && !avatarGescheitertRef.current && liveVideoSupported() ? { simId, avatar: true } : { simId }),
      });
      const j = (await res.json().catch(() => ({}))) as { ok?: boolean; ticket?: string; path?: string; code?: string; url?: string; error?: string };
      if (res.status === 403 && j.code === 'EINWILLIGUNG') {
        aus();
        opts.current.onConsent(j.url || '/einwilligung?typ=sprachaufnahme');
        return true;
      }
      // A4 (31.10.2026): KI für das Unternehmen aus → Meldung des Servers.
      if (res.status === 403 && j.code === 'KI_AUS') {
        aus();
        opts.current.onError(j.error || opts.current.texte.genericError);
        return true;
      }
      // Paket 1, C10: Der Lauf ist zu (Zeit um, Zuggrenze, Szenario fehlt) oder ein Limit greift → der passende
      // Satz oder das Banner.
      if (res.status === 409 || res.status === 410 || res.status === 429) {
        aus();
        opts.current.onApiFailure(res, j);
        return true;
      }
      if (!res.ok || !j.ok || !j.ticket || !j.path) {
        aus();
        return false;
      }
      karte = { ticket: j.ticket, path: j.path };
      // Zweiter Weg: auf Simli warten (höchstens die Frist dort). Ohne Sitzung geht es mit dem Ton weiter.
      if (simliLauf) {
        const s = await simliLauf;
        simliLauf = null;
        if (s) simliUebernehmen(s);
        else simliGescheitertRef.current = true;
      }
    } catch {
      aus();
      return false;
    } finally {
      // Ab hier läuft alles ohne Warten, bis `connRef.current` gesetzt ist — die Sperre geht nahtlos über.
      startingRef.current = false;
      setBusy(retryTimerRef.current != null);
    }
    // Paket 1, C12: inzwischen ausgeschaltet oder die Seite verlassen → keine Verbindung mehr öffnen.
    if (!wantRef.current) {
      setState('off');
      return true;
    }
    // Ohne Klick entstanden (still neu verbinden nach `finish`): reicht überall außer auf iOS.
    const audio = audioRef.current ?? vorbereiten();
    if (!audio) {
      aus();
      return false;
    }
    setYou('');
    setPersona('');
    opts.current.onError(null);
    // Paket 1, C10: der erste Grund, den diese Verbindung für ihr Ende nennt (Mikrofon, Fehler, Abschied).
    let cause: LiveEndCause | null = null;
    // Avatar-Probe: der Videospieler dieser Verbindung (null = gewöhnliche Verbindung mit Ton).
    let video: LiveVideo | null = null;
    const videoZu = (ausspielen: boolean) => {
      if (!video) return;
      if (videoRef.current === video) {
        videoRef.current = null;
        setAvatarAktiv(false);
      }
      if (ausspielen) video.finish();
      else video.close();
      video = null;
    };
    const conn = openLiveConnection(
      karte.path,
      karte.ticket,
      {
        onReady: (p) => {
          opts.current.onReady?.(p);
          // S1: Eröffnet die Rolle gleich, steht „denkt nach“ bis zum ersten Ton; sonst hört sie zu.
          if (p.eroeffnung) eroeffnetRef.current = simId;
          setDenkt(p.eroeffnung);
          if (p.avatar) {
            try {
              const v = createLiveVideo();
              v.setMuted(tonAusRef.current);
              v.setPaused(pausiertRef.current);
              // Der Browser spielt den Strom nicht: einmal still ohne Gesicht neu verbinden (Abriss ohne Grund).
              v.onFehler(() => {
                avatarGescheitertRef.current = true;
                conn.close();
              });
              videoRef.current?.close();
              v.attach(videoElRef.current);
              videoRef.current = v;
              video = v;
              setAvatarForm('hoch');
              setAvatarAktiv(true);
            } catch {
              avatarGescheitertRef.current = true;
              conn.close();
              return;
            }
          }
          if (pausiertRef.current) conn.pause();
          void audio
            .startMic((pcm) => conn.sendAudio(pcm))
            .then(() => {
              if (connRef.current !== conn) {
                // Paket 1, C11: verwaiste Verbindung schließen. Ihr Tonweg wird nur geschlossen, wenn ihn keine
                // neuere Verbindung nutzt.
                if (audioRef.current !== audio) audio.close();
                conn.close();
                return;
              }
              setState('on');
              if (retryRef.current > 0) {
                // Wieder da nach einem Abriss: kurz melden, dann Zähler zurück.
                zeigeWiederDa();
                retryRef.current = 0;
              }
            })
            .catch((e: unknown) => {
              // Paket 1, C10: Ein verweigertes oder nicht startbares Mikrofon ist kein Abriss. Verbindung zu,
              // der Satz folgt in onClose, es wird nicht neu verbunden.
              if (!cause) cause = { art: 'mic', error: e };
              conn.end();
            });
        },
        onYou: (text) => {
          setYou(text);
          // Kommt nach `thinking` noch Mitschrift, spricht die Person weiter: zurück von „denkt nach“ auf „hört zu“.
          setDenkt(false);
          setHinweis((n) => (n?.kind === 'idle' ? null : n));
        },
        // S31: Nach einer Unterbrechung trägt `persona` den gekürzten (auch leeren) Text. Die laufende Blase wird
        // ersetzt, nie angehängt.
        onPersona: (text) => setPersona(text),
        // Avatar-Probe: Der Ton steckt im Video; Beginn und Ende eines Redebeitrags meldet das Relais.
        onSpeaking: (on) => {
          if (!video) return;
          setSpricht(on);
          if (on) setDenkt(false);
        },
        onThinking: () => setDenkt(true),
        // C15: Das Relais verbindet sich neu zur KI. Das Mikrofon bleibt an, nur der Hinweis erscheint.
        onReconnecting: () => setHinweis({ kind: 'reconnecting' }),
        onReconnected: zeigeWiederDa,
        onEnded: (p) => opts.current.onEnded(p),
        onIdleWarn: (seconds) => setHinweis({ kind: 'idle', seconds }),
        onInterrupted: () => {
          // S31: sofort still, und dem Relais sagen, wie viel der Antwort wirklich zu hören war.
          // Avatar-Probe: Das Video verstummt von selbst (die KI bricht ihren Strom ab); ein Maß für das Gehörte gibt es nicht.
          // Zweiter Weg: Simli verwirft den Rest und nennt, wie viel zu hören war.
          const simli = simliRef.current;
          if (video) setSpricht(false);
          else if (simli?.aktiv()) conn.heard(simli.interrupt());
          else conn.heard(audio.interrupt());
          setDenkt(false);
        },
        onAudio: (daten) => {
          const simli = simliRef.current;
          if (video) video.append(daten);
          else if (simli?.aktiv()) simli.play(daten);
          else audio.play(daten);
        },
        onTurn: (turn) => {
          audio.answerDone();
          simliRef.current?.answerDone();
          if (video) setSpricht(false);
          setYou('');
          setPersona('');
          setDenkt(false);
          opts.current.onTurn(turn);
        },
        // Paket 1, C10: Fehler und Abschied merken; was daraus folgt, entscheidet onClose für alle Gründe an einer Stelle.
        onError: (code, message) => {
          if (!cause) cause = { art: 'error', code, message };
        },
        onBye: (reason) => {
          if (!cause) cause = { art: 'bye', reason };
        },
        onClose: (wsCode) => {
          if (connRef.current !== conn) {
            // Schon über `stop()` abgeräumt oder verwaist (Paket 1, C11).
            if (audioRef.current !== audio) audio.close();
            videoZu(false);
            return;
          }
          connRef.current = null;
          // Avatar-Probe: Nach einem Abschied oder einem Fehler spielt das Video noch aus, was schon da ist.
          if (video) {
            videoZu(cause != null);
            setSpricht(false);
          }
          setState('off');
          setYou('');
          setPersona('');
          setDenkt(false);
          // Paket 1, C10: je Grund ein Satz oder ein Banner. Neu verbunden wird nur beim Abriss ohne Grund
          // (Netz, Schlaf), einmal und nur, solange das Gespräch gewollt ist.
          const d = decideLiveEnd(cause ?? { art: 'close', wsCode }, retryRef.current >= 1);
          if (d.banner) opts.current.onBanner(d.banner);
          if (d.reconnect && wantRef.current) {
            // Das Mikrofon bleibt offen; es geht nur nichts hinaus, bis die neue Verbindung steht.
            audio.stopSending();
            retryRef.current += 1;
            setHinweis({ kind: 'reconnecting' });
            setBusy(true);
            // Paket 1, C12: Timer merken (`stop()` löscht ihn) und vor dem Neustart prüfen, ob das Gespräch noch gewollt ist.
            retryTimerRef.current = setTimeout(() => {
              retryTimerRef.current = null;
              if (!wantRef.current) {
                setHinweis(null);
                setBusy(false);
                return;
              }
              void verbindenRef.current(false).then((ok) => {
                if (connRef.current) return; // die neue Verbindung baut sich auf
                setHinweis(null);
                if (!ok) opts.current.onError(opts.current.texte.voiceLost);
              });
            }, 1000);
            return;
          }
          wantRef.current = false;
          setHinweis(null);
          // Die letzte Antwort (z. B. die Verabschiedung) spielt noch zu Ende; das Mikrofon ist sofort frei.
          if (audioRef.current === audio) audioRef.current = null;
          audio.finish();
          // Zweiter Weg: Auch bei Simli spielt der Abschied noch aus; erst danach verschwindet das Gesicht.
          const simli = simliRef.current;
          if (simli) {
            simliRef.current = null;
            void simli.finish().then(() => {
              if (!simliRef.current && !videoRef.current) setAvatarAktiv(false);
            });
          }
          if (d.message) opts.current.onError(opts.current.voiceText(d.message));
        },
      },
      { eroeffnung }
    );
    connRef.current = conn;
    return true;
  };

  const setStumm = useCallback((on: boolean) => {
    stummRef.current = on;
    audioRef.current?.setMicMuted(on);
    setStummState(on);
  }, []);

  const setTonAus = useCallback((on: boolean) => {
    tonAusRef.current = on;
    audioRef.current?.setOutputMuted(on);
    videoRef.current?.setMuted(on);
    simliRef.current?.setMuted(on);
    setTonAusState(on);
  }, []);

  const start = useCallback(
    async (o?: { eroeffnung?: boolean; simId?: string; avatar?: AvatarWahl }) => {
      // Paket 1, C11: Läuft schon ein Start, eine Verbindung oder ein Neuversuch, tut ein zweiter Klick nichts.
      if (connRef.current || startingRef.current || retryTimerRef.current) return;
      if (o && 'avatar' in o) {
        avatarWunschRef.current = o.avatar ?? null;
        // Wer das Gesicht ausdrücklich wieder einschaltet, bekommt einen neuen Versuch.
        if (o.avatar) avatarGescheitertRef.current = false;
      }
      // Jeder eigene Start versucht Simli neu; nur das stille Neuverbinden bleibt nach einem Fehlschlag beim Ton.
      simliGescheitertRef.current = false;
      const simId = o?.simId ?? opts.current.simId;
      laufRef.current = simId;
      wantRef.current = true;
      retryRef.current = 0;
      // Wer neu verbindet, will sprechen: Ein altes „stumm“ gilt nicht weiter.
      setStumm(false);
      const eroeffnung = o?.eroeffnung === true && simId != null && eroeffnetRef.current !== simId;
      if (eroeffnung) setDenkt(true);
      const ok = await verbindenRef.current(eroeffnung);
      if (!ok) opts.current.onUnavailable();
    },
    [setStumm]
  );

  const stop = useCallback(() => {
    wantRef.current = false;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (hinweisTimerRef.current) {
      clearTimeout(hinweisTimerRef.current);
      hinweisTimerRef.current = null;
    }
    const c = connRef.current;
    connRef.current = null;
    if (c) {
      try {
        c.end();
      } catch {
        /* schon zu */
      }
    }
    const a = audioRef.current;
    audioRef.current = null;
    a?.close();
    videoRef.current?.close();
    videoRef.current = null;
    const simli = simliRef.current;
    simliRef.current = null;
    simli?.close();
    setAvatarAktiv(false);
    pausiertRef.current = false;
    setState('off');
    setBusy(startingRef.current);
    setYou('');
    setPersona('');
    setHinweis(null);
    setDenkt(false);
    setSpricht(false);
  }, []);

  const pause = useCallback((on: boolean) => {
    pausiertRef.current = on;
    if (on) connRef.current?.pause();
    else connRef.current?.resume();
    audioRef.current?.setPaused(on);
    videoRef.current?.setPaused(on);
    simliRef.current?.setPaused(on);
  }, []);

  // Paket 1, C12 (12.11.2026): Beim Abbau der Seite alles freigeben.
  useEffect(() => stop, [stop]);

  return { state, busy, you, persona, hinweis, stumm, tonAus, spricht, denkt, avatarAktiv, avatarForm, videoElement, vorbereiten, start, stop, setStumm, setTonAus, pause };
}
