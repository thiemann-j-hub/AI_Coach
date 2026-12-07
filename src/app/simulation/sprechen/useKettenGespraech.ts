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
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { authFetch } from '@/lib/api-client';
import type { AzureDictation } from '@/lib/azure-stt';
import { createKettenTon, type KettenTon } from '@/lib/kette-ton';
import { createLiveAudio, liveAudioSupported, type LiveAudio } from '@/lib/live-audio';
import type { ApiFailureBody } from '@/lib/simulation/api-failure';
import { SEGMENT_STILLE_MS } from '@/lib/simulation/kette-regeln';
import { KettenSteuerung } from '@/lib/simulation/kette-steuerung';
import { dictationEndMessage } from '@/lib/simulation/live-failure';
import type { LiveGespraech, LiveGespraechOptions } from './useLiveGespraech';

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
        spiele: (mp3) => tonRef.current?.spiele(mp3),
        stopp: () => tonRef.current?.stopp() ?? 0,
        laeuft: () => Boolean(tonRef.current?.laeuft()),
      },
      jetzt: () => performance.now(),
      melde: {
        du: setYou,
        rolle: setPersona,
        denkt: setDenkt,
        zug: (z) => opts.current.onTurn({ ...z, ended: false }),
        zeitUm: () => {
          beendeErkennung();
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

  const stop = useCallback(() => {
    steuerung.stoppe();
    beendeErkennung();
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
      const ton = createKettenTon();
      ton.onSpricht((laeuft) => {
        if (!laeuft) steuerung.tonVerstummt();
        setSpricht(laeuft);
      });
      ton.onLeer(() => steuerung.tonLeer());
      tonRef.current = ton;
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
        tonRef.current?.spiele(mp3);
      } catch {
        /* ohne Ton steht die Eröffnung als Text da */
      }
    },
    [steuerung]
  );

  const start = useCallback(
    async (o?: { eroeffnung?: boolean; simId?: string; avatar?: unknown; eroeffnungsText?: string }): Promise<void> => {
      if (startingRef.current || erkennungRef.current) return;
      const lauf = o?.simId ?? opts.current.simId;
      if (!lauf) return;
      startingRef.current = true;
      wantRef.current = true;
      setBusy(true);
      setState('connecting');
      const aus = () => {
        wantRef.current = false;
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
        if (!wantRef.current) return;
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
      tonRef.current?.pausiere(on);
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
    avatarAktiv: false,
    avatarForm: 'hoch',
    videoElement: () => {},
    vorbereiten,
    start,
    stop,
    setStumm,
    setTonAus,
    pause,
  };
}
