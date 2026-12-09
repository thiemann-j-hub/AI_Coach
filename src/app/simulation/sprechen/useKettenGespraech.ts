'use client';

/**
 * Sprachgespräch über die Kette (06.12.2026, Blueprint „Coach-Rollenspiel“ 7.4): Spracherkennung → Claude Sonnet →
 * Stimme, Satz für Satz. Gilt für Rollenspiele mit langer Rolle (`sprechweg: 'kette'`); alle anderen sprechen weiter
 * über das Live-Modell (useLiveGespraech). Der Hook hat dieselbe Schnittstelle, damit Mikrofon-Check und
 * Sprechansicht unverändert bleiben.
 *
 * Die Gesprächsführung (wann ein Beitrag an den Server geht, wann die Rolle hörbar wird, Hineinreden, Reihenfolge
 * der Züge) steht ohne React in src/lib/simulation/kette-steuerung.ts und ist dort getestet. Dieser Hook verbindet
 * sie mit der Azure-Erkennung (Westeuropa), der Tonwiedergabe (src/lib/kette-ton.ts) und der Oberfläche.
 *
 * Gesicht (08.12.2026, Blueprint Nachtrag 6, Station A; nur Betreiber-Konten): Mit `avatar: 'simli'` entsteht neben
 * dem Start eine Sitzung bei Simli. Der Ton der Rolle geht dann dorthin statt an den eigenen Tonweg, und Simli
 * liefert Bild und Ton zurück (src/lib/kette-ton-simli.ts). Ist Simli nicht bereit oder endet seine Sitzung, läuft
 * das Gespräch mit dem eigenen Ton weiter. Den anderen Weg der Avatar-Probe (Google) gibt es auf der Kette nicht.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { authFetch } from '@/lib/api-client';
import type { AzureDictation } from '@/lib/azure-stt';
import { createKettenTon, type KettenTon } from '@/lib/kette-ton';
import { createKettenTonSimli, mp3ZuPcm24 } from '@/lib/kette-ton-simli';
import { createLiveAudio, liveAudioSupported, type LiveAudio } from '@/lib/live-audio';
import { liveSimliSupported, startLiveSimli, type LiveSimli } from '@/lib/live-simli';
import type { ApiFailureBody } from '@/lib/simulation/api-failure';
import { SEGMENT_STILLE_MS } from '@/lib/simulation/kette-regeln';
import { KettenSteuerung } from '@/lib/simulation/kette-steuerung';
import { dictationEndMessage } from '@/lib/simulation/live-failure';
import type { AvatarWahl, LiveGespraech, LiveGespraechOptions } from './useLiveGespraech';

export interface KettenGespraechOptions extends LiveGespraechOptions {
  /** BCP-47 der Gesprächssprache, z. B. de-DE. */
  lang: string;
  /** Gesprächssprache für die Stimme (de, en, es, fr). */
  locale: string;
  /** Stimme der Rolle. */
  voice?: string;
}

export function useKettenGespraech(options: KettenGespraechOptions): LiveGespraech {
  const opts = useRef(options);
  opts.current = options;

  const startingRef = useRef(false);
  const erkennungRef = useRef<AzureDictation | null>(null);
  const tonRef = useRef<KettenTon | null>(null);
  /** Gesicht: Wunsch (folgt der Option, kann im Klick über `start` gesetzt werden), Sitzung bei Simli und ihr Tonweg. */
  const avatarWunschRef = useRef<AvatarWahl>(options.avatar ?? null);
  avatarWunschRef.current = options.avatar ?? null;
  const simliRef = useRef<LiveSimli | null>(null);
  const simliTonRef = useRef<KettenTon | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  /** Tonweg des Mikrofon-Checks; mit dem Start des Gesprächs gibt er das Mikrofon an die Erkennung ab. */
  const checkRef = useRef<LiveAudio | null>(null);
  const eroeffnetRef = useRef<string | null>(null);
  /** Das Gespräch ist gewollt (für das Ende der Erkennung: gewollt oder abgebrochen). */
  const wantRef = useRef(false);
  const stummRef = useRef(false);
  const pausiertRef = useRef(false);

  const [state, setState] = useState<'off' | 'connecting' | 'on'>('off');
  const [busy, setBusy] = useState(false);
  const [you, setYou] = useState('');
  const [persona, setPersona] = useState('');
  const [stumm, setStummState] = useState(false);
  const [tonAus, setTonAusState] = useState(false);
  const [spricht, setSpricht] = useState(false);
  const [denkt, setDenkt] = useState(false);
  const [avatarAktiv, setAvatarAktiv] = useState(false);

  /** Der Tonweg, der gerade spielt: Simli, solange seine Sitzung steht, sonst der eigene. */
  const ton = () => simliTonRef.current ?? tonRef.current;

  const beendeErkennung = () => {
    wantRef.current = false;
    try {
      erkennungRef.current?.stop();
    } catch {
      /* schon gestoppt */
    }
    erkennungRef.current = null;
  };

  const steuerungRef = useRef<KettenSteuerung | null>(null);
  if (!steuerungRef.current) {
    steuerungRef.current = new KettenSteuerung({
      sprechzug: (body, signal) => authFetch('/api/simulation/sprechzug', { method: 'POST', body: JSON.stringify(body), signal }),
      ton: {
        spiele: (mp3) => ton()?.spiele(mp3),
        stopp: () => ton()?.stopp() ?? 0,
        laeuft: () => Boolean(ton()?.laeuft()),
      },
      jetzt: () => performance.now(),
      melde: {
        du: setYou,
        rolle: setPersona,
        denkt: setDenkt,
        zug: (z) => opts.current.onTurn({ ...z, ended: false }),
        zeitUm: () => {
          beendeErkennung();
          simliAus();
          setState('off');
          setYou('');
          opts.current.onBanner('timeUp');
        },
        fehler: (text) => opts.current.onError(text),
        apiFehler: (res, body) => opts.current.onApiFailure(res, body as ApiFailureBody | null),
      },
      texte: () => ({ genericError: opts.current.texte.genericError }),
    });
  }
  const steuerung = steuerungRef.current;

  /** Meldungen eines Tonwegs an Steuerung und Oberfläche. */
  const verdrahte = (t: KettenTon) => {
    t.onSpricht((laeuft) => {
      if (!laeuft) steuerung.tonVerstummt();
      setSpricht(laeuft);
    });
    t.onLeer(() => steuerung.tonLeer());
  };

  /** Gesicht aus: Die Sitzung bei Simli endet, der eigene Tonweg übernimmt. */
  function simliAus() {
    const t = simliTonRef.current;
    const s = simliRef.current;
    simliTonRef.current = null;
    simliRef.current = null;
    t?.schliessen();
    s?.close();
    if (t || s) setAvatarAktiv(false);
  }

  const videoElement = useCallback((el: HTMLVideoElement | null) => {
    videoElRef.current = el;
    simliRef.current?.attach(el);
  }, []);

  /** Sitzungskarte von unserem Server holen und die Sitzung bei Simli aufbauen. null = ohne Gesicht weiter. */
  const simliStarten = useCallback(async (lauf: string): Promise<LiveSimli | null> => {
    if (!liveSimliSupported()) return null;
    try {
      const res = await authFetch('/api/simulation/live/simli', { method: 'POST', body: JSON.stringify({ simId: lauf }) });
      const j = (await res.json().catch(() => null)) as { ok?: boolean; sessionToken?: string } | null;
      if (!res.ok || !j?.ok || !j.sessionToken) return null;
      return await startLiveSimli(j.sessionToken);
    } catch {
      return null;
    }
  }, []);

  const simliUebernehmen = (s: LiveSimli) => {
    simliAus();
    const t = createKettenTonSimli(s, mp3ZuPcm24());
    verdrahte(t);
    // Simli hat die Sitzung beendet: Das Gespräch läuft mit dem eigenen Ton weiter; was offen war, steht als Text da.
    s.onEnde(() => {
      if (simliRef.current !== s) return;
      simliRef.current = null;
      simliTonRef.current = null;
      t.schliessen();
      setAvatarAktiv(false);
      setSpricht(false);
      steuerung.tonVerstummt();
      steuerung.tonLeer();
    });
    s.setPaused(pausiertRef.current);
    s.attach(videoElRef.current);
    simliRef.current = s;
    simliTonRef.current = t;
    setAvatarAktiv(true);
  };

  const stop = useCallback(() => {
    steuerung.stoppe();
    beendeErkennung();
    simliAus();
    checkRef.current?.close();
    checkRef.current = null;
    setState('off');
    setBusy(false);
    setSpricht(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steuerung]);

  const vorbereiten = useCallback((): LiveAudio | null => {
    if (!liveAudioSupported()) return null;
    if (!tonRef.current) {
      const eigener = createKettenTon();
      verdrahte(eigener);
      tonRef.current = eigener;
    }
    tonRef.current.entsperren();
    // Für den Mikrofon-Check: Er öffnet das Mikrofon an diesem Tonweg und misst den Pegel.
    if (!checkRef.current) checkRef.current = createLiveAudio();
    checkRef.current.unlock();
    return checkRef.current;
  }, [steuerung]);

  /** Die Eröffnung der Rolle hörbar machen (einmal je Lauf), außer die Person spricht schon. */
  const sprichEroeffnung = useCallback(
    async (text: string) => {
      if (!text.trim() || !steuerung.darfEroeffnen()) return;
      try {
        const res = await authFetch('/api/tts', {
          method: 'POST',
          body: JSON.stringify({ text, voice: opts.current.voice, locale: opts.current.locale }),
        });
        if (!res.ok) return;
        const mp3 = await res.arrayBuffer();
        if (!steuerung.darfEroeffnen()) return;
        steuerung.eroeffnungHoerbar(text);
        ton()?.spiele(mp3);
      } catch {
        /* ohne Ton steht die Eröffnung als Text da */
      }
    },
    [steuerung]
  );

  const start = useCallback(
    async (o?: { eroeffnung?: boolean; simId?: string; avatar?: AvatarWahl; eroeffnungsText?: string }): Promise<void> => {
      if (startingRef.current || erkennungRef.current) return;
      const lauf = o?.simId ?? opts.current.simId;
      if (!lauf) return;
      // Der Wunsch kann im selben Klick gewechselt haben (Menü „⋯“), bevor die Option nachzieht.
      if (o && 'avatar' in o) avatarWunschRef.current = o.avatar ?? null;
      startingRef.current = true;
      wantRef.current = true;
      setBusy(true);
      setState('connecting');
      // Gesicht: Simli startet neben dem Abruf der Sprachkarte, damit schon die Eröffnung der Rolle ein Gesicht hat.
      const simliLauf: Promise<LiveSimli | null> | null =
        avatarWunschRef.current === 'simli' && !simliRef.current?.aktiv() ? simliStarten(lauf) : null;
      if (avatarWunschRef.current !== 'simli') simliAus();
      const aus = () => {
        wantRef.current = false;
        void simliLauf?.then((s) => s?.close());
        simliAus();
        setState('off');
      };
      try {
        const res = await authFetch('/api/speech-token');
        const j = (await res.json().catch(() => ({}))) as { ok?: boolean; token?: string; region?: string; code?: string; url?: string; error?: string };
        if (res.status === 403 && j.code === 'EINWILLIGUNG') {
          aus();
          opts.current.onConsent(j.url || '/einwilligung?typ=sprachaufnahme');
          return;
        }
        if (!res.ok) {
          aus();
          if (res.status === 429 || res.status === 403) opts.current.onApiFailure(res, j as ApiFailureBody);
          else opts.current.onUnavailable();
          return;
        }
        if (!j.ok || !j.token || !j.region) {
          aus();
          opts.current.onUnavailable();
          return;
        }
        const { startAzureDictation } = await import('@/lib/azure-stt');
        // Auf Simli warten (höchstens die Frist dort). Ohne Sitzung geht es mit dem eigenen Ton weiter.
        const simli = simliLauf ? await simliLauf : null;
        if (!wantRef.current) {
          simli?.close();
          return;
        }
        if (simli) simliUebernehmen(simli);
        // Das im Mikrofon-Check gewählte Gerät übernehmen; der Check gibt das Mikrofon frei.
        const deviceId = checkRef.current?.micDeviceId() ?? undefined;
        checkRef.current?.close();
        checkRef.current = null;
        steuerung.starte(lauf);
        const erkennung = startAzureDictation({
          token: j.token,
          region: j.region,
          lang: opts.current.lang,
          deviceId,
          stilleMs: SEGMENT_STILLE_MS,
          onZwischen: (text) => steuerung.aufZwischen(text),
          onText: (text) => steuerung.aufText(text),
          refreshToken: async () => {
            const r = await authFetch('/api/speech-token');
            const x = (await r.json().catch(() => null)) as { ok?: boolean; token?: string } | null;
            return r.ok && x?.ok && x.token ? x.token : null;
          },
          onEnd: (error) => {
            if (erkennungRef.current === erkennung) erkennungRef.current = null;
            const gewollt = !wantRef.current;
            const grund = dictationEndMessage(error, gewollt);
            if (grund) opts.current.onError(opts.current.voiceText(grund));
            if (!gewollt) {
              wantRef.current = false;
              setState('off');
            }
          },
        });
        erkennungRef.current = erkennung;
        if (stummRef.current || pausiertRef.current) erkennung.setAktiv(false);
        setState('on');
        opts.current.onReady?.({});
        if (o?.eroeffnung && eroeffnetRef.current !== lauf) {
          eroeffnetRef.current = lauf;
          if (o.eroeffnungsText) void sprichEroeffnung(o.eroeffnungsText);
        }
      } catch {
        aus();
        opts.current.onUnavailable();
      } finally {
        startingRef.current = false;
        setBusy(false);
      }
    },
    [steuerung, sprichEroeffnung]
  );

  const setStumm = useCallback(
    (on: boolean) => {
      stummRef.current = on;
      setStummState(on);
      erkennungRef.current?.setAktiv(!on && !pausiertRef.current);
      steuerung.setzeStumm(on);
    },
    [steuerung]
  );

  const setTonAus = useCallback(
    (on: boolean) => {
      setTonAusState(on);
      steuerung.setzeTonAus(on);
    },
    [steuerung]
  );

  const pause = useCallback(
    (on: boolean) => {
      pausiertRef.current = on;
      erkennungRef.current?.setAktiv(!on && !stummRef.current);
      ton()?.pausiere(on);
      steuerung.setzePause(on);
    },
    [steuerung]
  );

  // Beim Abbau der Seite alles freigeben: Erkennung, Ton, offene Antwort.
  useEffect(
    () => () => {
      stop();
      tonRef.current?.schliessen();
      tonRef.current = null;
    },
    [stop]
  );

  return {
    state,
    busy,
    you,
    persona,
    hinweis: null,
    stumm,
    tonAus,
    spricht,
    denkt,
    avatarAktiv,
    avatarForm: 'quadrat',
    videoElement,
    vorbereiten,
    start,
    stop,
    setStumm,
    setTonAus,
    pause,
  };
}
