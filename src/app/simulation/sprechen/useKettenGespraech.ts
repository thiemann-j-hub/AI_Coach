'use client';

/**
 * Sprachgespräch über die Kette (06.12.2026, Blueprint „Coach-Rollenspiel“ 7.4): Spracherkennung → Claude Sonnet →
 * Stimme, Satz für Satz. Gilt für Rollenspiele mit langer Rolle (`sprechweg: 'kette'`); alle anderen sprechen weiter
 * über das Live-Modell (useLiveGespraech). Der Hook hat dieselbe Schnittstelle, damit Mikrofon-Check und
 * Sprechansicht unverändert bleiben.
 *
 * Ablauf je Antwort:
 *   1. Die Person spricht. Azure (Westeuropa) schreibt im Browser mit; der Zwischenstand läuft in der Mitschrift.
 *   2. Redeende: Wirkt der Satz fertig, geht er nach rund einer Sekunde an den Server; wirkt er angefangen, wartet
 *      die Rolle länger (src/lib/simulation/kette-regeln.ts).
 *   3. `/api/simulation/sprechzug` streamt die Antwort: jeden Satz als Text und als Tonstück.
 *   4. Redet die Person hinein, ist die Stimme sofort still. Der nächste Zug nennt dem Server, wie viele Sätze zu
 *      hören waren; im Verlauf steht nur das.
 * Was das Mikrofon von der Stimme der Rolle aufnimmt (Lautsprecher), zählt nicht als Beitrag (`istEcho`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { authFetch } from '@/lib/api-client';
import type { AzureDictation } from '@/lib/azure-stt';
import { createKettenTon, type KettenTon } from '@/lib/kette-ton';
import { createLiveAudio, liveAudioSupported, type LiveAudio } from '@/lib/live-audio';
import type { ApiFailureBody } from '@/lib/simulation/api-failure';
import { istEcho, leseEreignisse, tonBytes, unterbrichtDieRolle, wartezeitMs } from '@/lib/simulation/kette-regeln';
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

/** So lange nach dem Ende der Stimme kann ihr Nachhall noch als erkannter Text ankommen. */
const NACHHALL_MS = 2500;

interface LaufendeAntwort {
  saetze: string[];
  tonErhalten: number;
  fertig: boolean;
  timeUp: boolean;
  userTurnsLeft: number;
  gemeldet: boolean;
}

export function useKettenGespraech(options: KettenGespraechOptions): LiveGespraech {
  const opts = useRef(options);
  opts.current = options;

  const wantRef = useRef(false);
  const laufRef = useRef<string | null>(null);
  const startingRef = useRef(false);
  const erkennungRef = useRef<AzureDictation | null>(null);
  const tonRef = useRef<KettenTon | null>(null);
  /** Tonweg des Mikrofon-Checks; mit dem Start des Gesprächs gibt er das Mikrofon an die Erkennung ab. */
  const checkRef = useRef<LiveAudio | null>(null);
  const abbruchRef = useRef<AbortController | null>(null);
  const antwortRef = useRef<LaufendeAntwort | null>(null);
  /** Text, den die Rolle gerade spricht oder zuletzt gesprochen hat (für die Echo-Prüfung). */
  const rollenTextRef = useRef('');
  /** Gesammelter eigener Beitrag bis zum Absenden. */
  const beitragRef = useRef('');
  const warteRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Nach einer Unterbrechung: so viele Sätze der vorigen Antwort waren zu hören. */
  const gehoertRef = useRef<number | null>(null);
  const stummRef = useRef(false);
  const tonAusRef = useRef(false);
  const pausiertRef = useRef(false);
  const eroeffnetRef = useRef<string | null>(null);
  /** Zeitpunkt, zu dem die Stimme der Rolle zuletzt verstummte: Ihr Nachhall im Mikrofon kommt kurz danach noch an. */
  const tonEndeRef = useRef(0);

  const [state, setState] = useState<'off' | 'connecting' | 'on'>('off');
  const [busy, setBusy] = useState(false);
  const [you, setYou] = useState('');
  const [persona, setPersona] = useState('');
  const [stumm, setStummState] = useState(false);
  const [tonAus, setTonAusState] = useState(false);
  const [spricht, setSpricht] = useState(false);
  const [denkt, setDenkt] = useState(false);

  const warteAus = () => {
    if (warteRef.current) clearTimeout(warteRef.current);
    warteRef.current = null;
  };

  /** Die Antwort der Rolle in den Verlauf geben (einmal), sobald sie gehört oder unterbrochen ist. */
  const meldeAntwort = useCallback((text: string) => {
    const a = antwortRef.current;
    if (!a || a.gemeldet) return;
    a.gemeldet = true;
    antwortRef.current = null;
    setPersona('');
    setDenkt(false);
    if (text.trim()) {
      opts.current.onTurn({ user: null, persona: text.trim(), userTurnsLeft: a.userTurnsLeft, timeUp: a.timeUp, ended: false });
    }
    if (a.timeUp) {
      // Die Rolle hat sich verabschiedet: Es bleibt nur die Auswertung, das Mikrofon geht aus.
      wantRef.current = false;
      try {
        erkennungRef.current?.stop();
      } catch {
        /* schon gestoppt */
      }
      erkennungRef.current = null;
      setState('off');
      setYou('');
      opts.current.onBanner('timeUp');
    }
  }, []);

  /** Ist die Antwort vollständig angekommen und zu Ende gespielt, geht sie in den Verlauf. */
  const pruefeAbschluss = useCallback(() => {
    const a = antwortRef.current;
    if (!a || !a.fertig) return;
    const tonOffen = !tonAusRef.current && a.tonErhalten < a.saetze.length;
    if (tonOffen || tonRef.current?.laeuft()) return;
    meldeAntwort(a.saetze.join(' '));
  }, [meldeAntwort]);

  /** Der Rolle ins Wort fallen: Stimme still, Antwort abbrechen, Gehörtes merken. */
  const unterbrich = useCallback(() => {
    const a = antwortRef.current;
    const gehoert = tonRef.current?.stopp() ?? 0;
    abbruchRef.current?.abort();
    abbruchRef.current = null;
    if (!a) return;
    const ganz = a.fertig && gehoert >= a.saetze.length;
    if (!ganz) gehoertRef.current = Math.min(gehoert, a.saetze.length);
    const text = a.saetze.slice(0, gehoert).join(' ');
    meldeAntwort(ganz || !text ? text : text + ' …');
    setDenkt(false);
    setPersona('');
  }, [meldeAntwort]);

  const sende = useCallback(async () => {
    warteAus();
    const message = beitragRef.current.trim();
    const simId = laufRef.current;
    if (!message || !simId || !wantRef.current) return;
    beitragRef.current = '';
    // Läuft noch eine Antwort, hat die Person hineingeredet: erst Ruhe, dann der neue Beitrag.
    if (antwortRef.current) unterbrich();
    setYou('');
    opts.current.onError(null);
    opts.current.onTurn({ user: message, persona: null, userTurnsLeft: 0, timeUp: false, ended: false });
    const antwort: LaufendeAntwort = { saetze: [], tonErhalten: 0, fertig: false, timeUp: false, userTurnsLeft: 0, gemeldet: false };
    antwortRef.current = antwort;
    rollenTextRef.current = '';
    setDenkt(true);
    const abbruch = new AbortController();
    abbruchRef.current = abbruch;
    const gehoert = gehoertRef.current;
    gehoertRef.current = null;
    try {
      const res = await authFetch('/api/simulation/sprechzug', {
        method: 'POST',
        body: JSON.stringify({ simId, message, ton: !tonAusRef.current, ...(gehoert != null ? { gehoertSaetze: gehoert } : {}) }),
        signal: abbruch.signal,
      });
      if (!res.ok || !res.body || !(res.headers.get('content-type') ?? '').includes('text/event-stream')) {
        const body = (await res.json().catch(() => null)) as ApiFailureBody | null;
        if (antwortRef.current === antwort) antwortRef.current = null;
        setDenkt(false);
        opts.current.onApiFailure(res, body);
        return;
      }
      const leser = res.body.getReader();
      const dec = new TextDecoder();
      let puffer = '';
      for (;;) {
        const { done, value } = await leser.read();
        if (done) break;
        puffer += dec.decode(value, { stream: true });
        const { ereignisse, rest } = leseEreignisse(puffer);
        puffer = rest;
        for (const ev of ereignisse) {
          if (antwortRef.current !== antwort) continue;
          if (ev.t === 'satz') {
            antwort.saetze[ev.i] = ev.text;
            rollenTextRef.current = antwort.saetze.join(' ');
            setPersona(rollenTextRef.current);
            if (tonAusRef.current) setDenkt(false);
          } else if (ev.t === 'ton') {
            antwort.tonErhalten++;
            if (ev.b64 && !tonAusRef.current) {
              setDenkt(false);
              tonRef.current?.spiele(tonBytes(ev.b64));
            }
          } else if (ev.t === 'fertig') {
            // Der Server schickt alle Tonstücke vor „fertig“; was jetzt fehlt, kommt nicht mehr.
            antwort.tonErhalten = antwort.saetze.length;
            antwort.fertig = true;
            antwort.timeUp = ev.timeUp === true;
            antwort.userTurnsLeft = ev.userTurnsLeft;
          } else if (ev.t === 'fehler') {
            opts.current.onError(opts.current.texte.genericError);
            antwort.tonErhalten = antwort.saetze.length;
            antwort.fertig = true;
          }
        }
        pruefeAbschluss();
      }
      if (antwortRef.current === antwort) {
        // Der Strom endete ohne „fertig“ (Netz): Was da ist, zählt.
        antwort.tonErhalten = antwort.saetze.length;
        if (!antwort.fertig) antwort.fertig = true;
        pruefeAbschluss();
      }
    } catch {
      // Abbruch durch Hineinreden ist kein Fehler; alles andere bekommt einen Satz.
      if (!abbruch.signal.aborted) {
        if (antwortRef.current === antwort) {
          antwort.tonErhalten = antwort.saetze.length;
          antwort.fertig = true;
          pruefeAbschluss();
        }
        setDenkt(false);
        opts.current.onError(opts.current.texte.genericError);
      }
    } finally {
      if (abbruchRef.current === abbruch) abbruchRef.current = null;
    }
  }, [pruefeAbschluss, unterbrich]);

  /** Mitlaufender Zwischenstand der Erkennung. */
  const aufZwischen = useCallback(
    (text: string) => {
      if (stummRef.current || pausiertRef.current) return;
      const rolleSpricht = Boolean(antwortRef.current) || Boolean(tonRef.current?.laeuft());
      if (rolleSpricht) {
        if (!unterbrichtDieRolle(text, rollenTextRef.current)) return;
        unterbrich();
      } else if (performance.now() - tonEndeRef.current < NACHHALL_MS && istEcho(text, rollenTextRef.current)) {
        return;
      }
      // Die Person spricht weiter: noch nicht absenden.
      warteAus();
      setYou((beitragRef.current ? beitragRef.current + ' ' : '') + text);
    },
    [unterbrich]
  );

  /** Ein Satzteil ist fertig erkannt. */
  const aufText = useCallback(
    (text: string) => {
      if (stummRef.current || pausiertRef.current) return;
      const rolleSpricht = Boolean(antwortRef.current) || Boolean(tonRef.current?.laeuft());
      if (rolleSpricht) {
        if (istEcho(text, rollenTextRef.current)) return;
        unterbrich();
      } else if (performance.now() - tonEndeRef.current < NACHHALL_MS && istEcho(text, rollenTextRef.current)) {
        return;
      }
      beitragRef.current = (beitragRef.current ? beitragRef.current + ' ' : '') + text;
      setYou(beitragRef.current);
      warteAus();
      warteRef.current = setTimeout(() => void sende(), wartezeitMs(beitragRef.current));
    },
    [sende, unterbrich]
  );

  const stop = useCallback(() => {
    wantRef.current = false;
    warteAus();
    abbruchRef.current?.abort();
    abbruchRef.current = null;
    antwortRef.current = null;
    beitragRef.current = '';
    try {
      erkennungRef.current?.stop();
    } catch {
      /* schon gestoppt */
    }
    erkennungRef.current = null;
    tonRef.current?.stopp();
    checkRef.current?.close();
    checkRef.current = null;
    setState('off');
    setBusy(false);
    setYou('');
    setPersona('');
    setDenkt(false);
    setSpricht(false);
  }, []);

  const vorbereiten = useCallback((): LiveAudio | null => {
    if (!liveAudioSupported()) return null;
    if (!tonRef.current) {
      const ton = createKettenTon();
      ton.onSpricht((laeuft) => {
        if (!laeuft) tonEndeRef.current = performance.now();
        setSpricht(laeuft);
      });
      ton.onLeer(() => pruefeAbschluss());
      tonRef.current = ton;
    }
    tonRef.current.entsperren();
    // Für den Mikrofon-Check: Er öffnet das Mikrofon an diesem Tonweg und misst den Pegel.
    if (!checkRef.current) checkRef.current = createLiveAudio();
    checkRef.current.unlock();
    return checkRef.current;
  }, [pruefeAbschluss]);

  /** Die Eröffnung der Rolle hörbar machen (einmal je Lauf). */
  const sprichEroeffnung = useCallback(async (text: string) => {
    if (tonAusRef.current || !text.trim()) return;
    rollenTextRef.current = text;
    try {
      const res = await authFetch('/api/tts', {
        method: 'POST',
        body: JSON.stringify({ text, voice: opts.current.voice, locale: opts.current.locale }),
      });
      if (!res.ok) return;
      const mp3 = await res.arrayBuffer();
      if (wantRef.current && !tonAusRef.current) tonRef.current?.spiele(mp3);
    } catch {
      /* ohne Ton steht die Eröffnung als Text da */
    }
  }, []);

  const start = useCallback(
    async (o?: { eroeffnung?: boolean; simId?: string; avatar?: unknown; eroeffnungsText?: string }): Promise<void> => {
      if (startingRef.current || erkennungRef.current) return;
      const lauf = o?.simId ?? opts.current.simId;
      if (!lauf) return;
      startingRef.current = true;
      wantRef.current = true;
      laufRef.current = lauf;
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
        const erkennung = startAzureDictation({
          token: j.token,
          region: j.region,
          lang: opts.current.lang,
          deviceId,
          stilleMs: 600,
          onZwischen: aufZwischen,
          onText: aufText,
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
    [aufText, aufZwischen, sprichEroeffnung]
  );

  const setStumm = useCallback((on: boolean) => {
    stummRef.current = on;
    setStummState(on);
    erkennungRef.current?.setAktiv(!on && !pausiertRef.current);
    if (on) {
      warteAus();
      setYou(beitragRef.current);
    } else if (beitragRef.current.trim()) {
      warteRef.current = setTimeout(() => void sende(), wartezeitMs(beitragRef.current));
    }
  }, [sende]);

  const setTonAus = useCallback(
    (on: boolean) => {
      tonAusRef.current = on;
      setTonAusState(on);
      if (on) {
        tonRef.current?.stopp();
        pruefeAbschluss();
      }
    },
    [pruefeAbschluss]
  );

  const pause = useCallback((on: boolean) => {
    pausiertRef.current = on;
    erkennungRef.current?.setAktiv(!on && !stummRef.current);
    tonRef.current?.pausiere(on);
    if (on) warteAus();
    else if (beitragRef.current.trim()) warteRef.current = setTimeout(() => void sende(), wartezeitMs(beitragRef.current));
  }, [sende]);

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
