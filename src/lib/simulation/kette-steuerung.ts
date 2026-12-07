/**
 * Gesprächssteuerung des Sprechwegs „Kette“ (07.12.2026), ohne React und ohne Browser, damit sie getestet werden
 * kann: Niemand kann hier mit echtem Mikrofon prüfen. Der Hook `useKettenGespraech` verbindet sie mit Erkennung,
 * Tonwiedergabe und Oberfläche.
 *
 * Ablauf je Beitrag:
 *   1. Die Erkennung meldet Zwischenstände und fertige Satzteile (`aufZwischen`, `aufText`).
 *   2. Nach kurzer Stille geht der Beitrag schon an den Server (vorab, `VORAB_MS`): Die Antwort entsteht, während
 *      die Person vielleicht noch überlegt.
 *   3. Hörbar wird die Antwort erst, wenn die Person lange genug schweigt (`GEDULD_MS`, nach Art des Satzendes).
 *      Spricht die Person vorher weiter, wird die Antwort ungehört verworfen; der nächste Zug sagt dem Server
 *      „nichts davon gehört“, und die Rolle bekommt beide Teile des Beitrags zusammen.
 *   4. Fällt die Person der hörbaren Rolle ins Wort (mindestens zwei eigene Wörter), verstummt die Stimme; der
 *      nächste Zug nennt, wie viele Sätze zu hören waren.
 *   5. Ein Zug geht erst an den Server, wenn der vorige dort gespeichert ist. Ein vorab gesendeter Zug wird deshalb
 *      nie abgebrochen, sondern zu Ende gelesen (sonst überholt der nächste ihn auf dem Server).
 *
 * Anlass: Owner-Probe vom 07.12.2026 mit Dr. Nolan. Sechsmal ging ein Beitrag nach gut einer Sekunde Stille an die
 * Rolle, während er noch formulierte; einmal sprach sie ihm hörbar dazwischen.
 */
import {
  SEGMENT_STILLE_MS,
  freigabeStand,
  geduldMs,
  istEcho,
  leseEreignisse,
  sendeWartezeitMs,
  tonBytes,
  unterbrichtDieRolle,
  type KettenEreignis,
} from './kette-regeln';

/** So lange nach dem Ende der Stimme kann ihr Nachhall noch als erkannter Text ankommen. */
export const NACHHALL_MS = 2500;
/** Längstens so lange wartet ein Zug darauf, dass der vorige gespeichert ist. */
export const REIHENFOLGE_MAX_MS = 15_000;
/** Die Eröffnung wird übersprungen, wenn die Person in dieser Zeit gesprochen hat. */
export const GEDULD_FUER_EROEFFNUNG_MS = 1500;

export interface KettenZug {
  user: string | null;
  persona: string | null;
  userTurnsLeft: number;
  timeUp: boolean;
}

export interface KettenAbhaengigkeiten {
  /** POST /api/simulation/sprechzug. */
  sprechzug(body: Record<string, unknown>, signal: AbortSignal): Promise<Response>;
  ton: { spiele(mp3: ArrayBuffer): void; stopp(): number; laeuft(): boolean };
  /** Uhr in Millisekunden (Browser: performance.now). */
  jetzt(): number;
  melde: {
    du(text: string): void;
    rolle(text: string): void;
    denkt(on: boolean): void;
    zug(z: KettenZug): void;
    zeitUm(): void;
    fehler(text: string | null): void;
    apiFehler(res: Response, body: unknown): void;
  };
  texte(): { genericError: string };
}

interface Antwort {
  saetze: string[];
  tonErhalten: number;
  fertig: boolean;
  timeUp: boolean;
  userTurnsLeft: number;
  gemeldet: boolean;
  /** Die Antwort darf hörbar sein. */
  freigegeben: boolean;
  /** Tonstücke, die vor der Freigabe ankamen. */
  puffer: ArrayBuffer[];
  /** Frühester Zeitpunkt, zu dem die Antwort hörbar werden darf. */
  ab: number;
}

export class KettenSteuerung {
  private simId: string | null = null;
  private aktiv = false;
  private stumm = false;
  private pausiert = false;
  private tonAus = false;
  private antwort: Antwort | null = null;
  /** Was die Rolle zuletzt hörbar gesagt hat (für die Echo-Prüfung). */
  private rollenText = '';
  private beitrag = '';
  private letzteSprache = Number.NEGATIVE_INFINITY;
  private tonEnde = Number.NEGATIVE_INFINITY;
  /** Für den nächsten Zug: so viele Sätze der vorigen Antwort waren zu hören (null: alle oder keine offene). */
  private gehoert: number | null = null;
  private warteTimer: ReturnType<typeof setTimeout> | null = null;
  private freigabeTimer: ReturnType<typeof setTimeout> | null = null;
  private vorigerZug: Promise<void> | null = null;
  private readonly abbrueche = new Set<AbortController>();

  constructor(private readonly d: KettenAbhaengigkeiten) {}

  starte(simId: string): void {
    this.simId = simId;
    this.aktiv = true;
  }

  stoppe(): void {
    this.aktiv = false;
    this.warteAus();
    this.freigabeAus();
    for (const a of this.abbrueche) a.abort();
    this.abbrueche.clear();
    this.antwort = null;
    this.vorigerZug = null;
    this.beitrag = '';
    this.gehoert = null;
    this.d.ton.stopp();
    this.d.melde.du('');
    this.d.melde.rolle('');
    this.d.melde.denkt(false);
  }

  /** Zwischenstand der Erkennung: Die Person spricht gerade. */
  aufZwischen(text: string): void {
    if (!this.aktiv || this.stumm || this.pausiert) return;
    if (!this.personSpricht(text)) return;
    this.letzteSprache = this.d.jetzt();
    this.warteAus();
    this.d.melde.du((this.beitrag ? this.beitrag + ' ' : '') + text);
  }

  /** Ein Satzteil ist fertig erkannt (nach `SEGMENT_STILLE_MS` Stille). */
  aufText(text: string): void {
    if (!this.aktiv || this.stumm || this.pausiert) return;
    if (!this.personSpricht(text)) return;
    this.letzteSprache = Math.max(this.letzteSprache, this.d.jetzt() - SEGMENT_STILLE_MS);
    this.beitrag = (this.beitrag ? this.beitrag + ' ' : '') + text;
    this.d.melde.du(this.beitrag);
    this.planeSenden();
  }

  /** Die Stimme der Rolle ist verstummt (zu Ende gespielt oder unterbrochen). */
  tonVerstummt(): void {
    this.tonEnde = this.d.jetzt();
  }

  /** Alles Angehängte ist gespielt. */
  tonLeer(): void {
    this.pruefeAbschluss();
  }

  /** Darf die Eröffnung der Rolle jetzt hörbar werden? Nicht, wenn die Person schon spricht. */
  darfEroeffnen(): boolean {
    return this.aktiv && !this.tonAus && !this.beitrag && !this.antwort && this.d.jetzt() - this.letzteSprache > GEDULD_FUER_EROEFFNUNG_MS;
  }

  /** Die Eröffnung wird hörbar (ihr Nachhall soll nicht als Beitrag zählen). */
  eroeffnungHoerbar(text: string): void {
    this.rollenText = text;
  }

  setzeStumm(on: boolean): void {
    this.stumm = on;
    if (on) this.warteAus();
    else this.planeSenden();
  }

  setzePause(on: boolean): void {
    this.pausiert = on;
    if (on) this.warteAus();
    else this.planeSenden();
  }

  setzeTonAus(on: boolean): void {
    this.tonAus = on;
    if (!on) return;
    this.d.ton.stopp();
    if (this.antwort) this.antwort.puffer = [];
    this.pruefeFreigabe();
    this.pruefeAbschluss();
  }

  /**
   * Die Person spricht: Hält die Rolle eine Antwort zurück, wird sie verworfen. Spricht die Rolle hörbar, verstummt
   * sie bei mindestens zwei eigenen Wörtern. Rückgabe false: Der Text zählt nicht (Echo, einzelnes Wort).
   */
  private personSpricht(text: string): boolean {
    const hoerbar = this.d.ton.laeuft();
    const a = this.antwort;
    if (a && !a.freigegeben && !hoerbar) {
      this.verwerfe();
      return true;
    }
    if (hoerbar) {
      if (!unterbrichtDieRolle(text, this.rollenText)) return false;
      this.unterbrich();
      return true;
    }
    if (this.d.jetzt() - this.tonEnde < NACHHALL_MS && istEcho(text, this.rollenText)) return false;
    return true;
  }

  private planeSenden(): void {
    this.warteAus();
    if (!this.beitrag.trim() || this.stumm || this.pausiert) return;
    this.warteTimer = setTimeout(() => void this.sende(), sendeWartezeitMs(this.beitrag));
  }

  private warteAus(): void {
    if (this.warteTimer) clearTimeout(this.warteTimer);
    this.warteTimer = null;
  }

  private freigabeAus(): void {
    if (this.freigabeTimer) clearTimeout(this.freigabeTimer);
    this.freigabeTimer = null;
  }

  /** Eine noch zurückgehaltene Antwort ungehört verwerfen. Rückgabe false: Es gab keine zurückgehaltene. */
  private verwerfe(): boolean {
    const a = this.antwort;
    if (!a || a.freigegeben) return false;
    a.gemeldet = true;
    a.puffer = [];
    this.antwort = null;
    this.freigabeAus();
    this.gehoert = 0;
    this.d.melde.denkt(false);
    this.d.melde.rolle('');
    return true;
  }

  /** Der hörbaren Rolle ins Wort fallen: Stimme still, Gehörtes in den Verlauf und für den nächsten Zug merken. */
  private unterbrich(): void {
    const gehoert = this.d.ton.stopp();
    this.freigabeAus();
    const a = this.antwort;
    if (!a) return;
    if (!a.freigegeben) {
      this.verwerfe();
      return;
    }
    a.puffer = [];
    const ganz = a.fertig && gehoert >= a.saetze.length;
    if (!ganz) this.gehoert = Math.min(gehoert, a.saetze.length);
    const text = a.saetze.slice(0, gehoert).filter(Boolean).join(' ');
    this.meldeAntwort(ganz || !text ? text : text + ' …');
  }

  private meldeAntwort(text: string): void {
    const a = this.antwort;
    if (!a || a.gemeldet) return;
    a.gemeldet = true;
    this.antwort = null;
    this.freigabeAus();
    this.d.melde.rolle('');
    this.d.melde.denkt(false);
    if (text.trim()) this.d.melde.zug({ user: null, persona: text.trim(), userTurnsLeft: a.userTurnsLeft, timeUp: a.timeUp });
    if (a.timeUp) {
      // Die Rolle hat sich verabschiedet: Es bleibt nur die Auswertung.
      this.aktiv = false;
      this.warteAus();
      this.d.melde.zeitUm();
    }
  }

  /** Vollständig angekommen und zu Ende gespielt: in den Verlauf. */
  private pruefeAbschluss(): void {
    const a = this.antwort;
    if (!a || !a.fertig || !a.freigegeben) return;
    if (!this.tonAus && (a.tonErhalten < a.saetze.length || a.puffer.length)) return;
    if (this.d.ton.laeuft()) return;
    this.meldeAntwort(a.saetze.filter(Boolean).join(' '));
  }

  /** Darf die Antwort hörbar werden? Sonst Zeitgeber bis zum Ende der Geduld. */
  private pruefeFreigabe(): void {
    const a = this.antwort;
    if (!a || a.freigegeben) return;
    const jetzt = this.d.jetzt();
    const stand = freigabeStand({
      jetzt,
      ab: a.ab,
      tonDa: a.puffer.length > 0,
      textDa: a.saetze.some(Boolean),
      fertig: a.fertig,
      tonAus: this.tonAus,
    });
    if (stand === 'zuhoeren') {
      this.freigabeAus();
      this.freigabeTimer = setTimeout(() => this.pruefeFreigabe(), Math.max(10, Math.ceil(a.ab - jetzt) + 5));
      return;
    }
    if (stand === 'denkt') {
      this.d.melde.denkt(true);
      return;
    }
    a.freigegeben = true;
    this.freigabeAus();
    this.rollenText = a.saetze.filter(Boolean).join(' ');
    this.d.melde.rolle(this.rollenText);
    this.d.melde.denkt(false);
    const puffer = a.puffer.splice(0);
    if (!this.tonAus) for (const t of puffer) this.d.ton.spiele(t);
    this.pruefeAbschluss();
  }

  private ereignis(a: Antwort, ev: KettenEreignis): void {
    if (ev.t === 'satz') {
      a.saetze[ev.i] = ev.text;
      if (a.freigegeben) {
        this.rollenText = a.saetze.filter(Boolean).join(' ');
        this.d.melde.rolle(this.rollenText);
      }
    } else if (ev.t === 'ton') {
      a.tonErhalten++;
      if (ev.b64 && !this.tonAus) {
        const t = tonBytes(ev.b64);
        if (a.freigegeben) this.d.ton.spiele(t);
        else a.puffer.push(t);
      }
    } else if (ev.t === 'fertig') {
      // Der Server schickt alle Tonstücke vor „fertig“; was jetzt fehlt, kommt nicht mehr.
      a.tonErhalten = a.saetze.length;
      a.fertig = true;
      a.timeUp = ev.timeUp === true;
      a.userTurnsLeft = ev.userTurnsLeft;
    } else if (ev.t === 'fehler') {
      this.d.melde.fehler(this.d.texte().genericError);
      a.tonErhalten = a.saetze.length;
      a.fertig = true;
    }
  }

  /** Den gesammelten Beitrag an den Server geben (vorab); die Antwort wird gelesen und nach der Geduld hörbar. */
  async sende(): Promise<void> {
    this.warteAus();
    const message = this.beitrag.trim();
    const simId = this.simId;
    if (!message || !simId || !this.aktiv) return;
    this.beitrag = '';
    if (this.antwort && !this.verwerfe()) this.unterbrich();
    this.d.melde.du('');
    this.d.melde.fehler(null);
    this.d.melde.zug({ user: message, persona: null, userTurnsLeft: 0, timeUp: false });
    const a: Antwort = {
      saetze: [],
      tonErhalten: 0,
      fertig: false,
      timeUp: false,
      userTurnsLeft: 0,
      gemeldet: false,
      freigegeben: false,
      puffer: [],
      ab: this.letzteSprache + geduldMs(message),
    };
    this.antwort = a;
    this.d.melde.denkt(false);
    this.pruefeFreigabe();

    const vorher = this.vorigerZug;
    let zugFertig: () => void = () => {};
    const dieser = new Promise<void>((r) => {
      zugFertig = r;
    });
    this.vorigerZug = dieser;
    const abbruch = new AbortController();
    this.abbrueche.add(abbruch);
    try {
      // Erst wenn der vorige Zug gespeichert ist; sonst überholt dieser ihn auf dem Server.
      if (vorher) await Promise.race([vorher, new Promise<void>((r) => setTimeout(r, REIHENFOLGE_MAX_MS))]);
      if (!this.aktiv || abbruch.signal.aborted) return;
      const gehoert = this.gehoert;
      this.gehoert = null;
      const res = await this.d.sprechzug(
        { simId, message, ton: !this.tonAus, ...(gehoert != null ? { gehoertSaetze: gehoert } : {}) },
        abbruch.signal
      );
      if (!res.ok || !res.body || !(res.headers.get('content-type') ?? '').includes('text/event-stream')) {
        const body = await res.json().catch(() => null);
        if (this.antwort === a) {
          this.antwort = null;
          this.freigabeAus();
          this.d.melde.denkt(false);
        }
        this.d.melde.apiFehler(res, body);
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
        // Verworfen oder unterbrochen: weiterlesen (der Zug wird so zu Ende gespeichert), aber nichts mehr zeigen.
        if (this.antwort !== a) continue;
        for (const ev of ereignisse) this.ereignis(a, ev);
        this.pruefeFreigabe();
        this.pruefeAbschluss();
      }
      if (this.antwort === a) {
        // Der Strom endete ohne „fertig“ (Netz): Was da ist, zählt.
        a.tonErhalten = a.saetze.length;
        a.fertig = true;
        this.pruefeFreigabe();
        this.pruefeAbschluss();
      }
    } catch {
      if (!abbruch.signal.aborted) {
        if (this.antwort === a) {
          a.tonErhalten = a.saetze.length;
          a.fertig = true;
          this.pruefeFreigabe();
          this.pruefeAbschluss();
        }
        this.d.melde.fehler(this.d.texte().genericError);
      }
    } finally {
      this.abbrueche.delete(abbruch);
      zugFertig();
      if (this.vorigerZug === dieser) this.vorigerZug = null;
    }
  }
}
