/**
 * Verbrauch und Kosten des Sprachwegs (04.12.2026, Nordskills-Auswertung Schritt 1b).
 *
 * Anlass: Für das gesprochene Gespräch wussten wir weder Tokens noch Kosten. Das Live-Modell meldet den Verbrauch je
 * Antwort (`usageMetadata`); das Relais zählt ihn je Lauf zusammen (`liveStats.verbrauch`), die Qualitäts-Statistik
 * rechnet daraus Kosten je Gesprächsminute.
 *
 * Abrechnung laut Google (Preisseite, gelesen am 04.12.2026): Je Antwort wird der GANZE bisherige Gesprächsinhalt der
 * Sitzung neu berechnet, auch der Ton beider Seiten (rund 25 Tokens je Sekunde). Die Summe der gemeldeten
 * Eingabe-Tokens über alle Antworten ist deshalb die Abrechnungsgröße und wächst mit der Gesprächslänge überproportional.
 * Einen Zwischenspeicher-Rabatt gibt es im Live-Weg nicht.
 *
 * Die Preise sind Listenpreise und eine Schätzung, kein Rechnungsbetrag. Reine Funktionen, ohne Server-Abhängigkeit.
 */

/** Verbrauch eines Laufs im Sprachweg, über alle Sitzungen zusammengezählt. */
export interface LiveVerbrauch {
  /** Antworten des Modells, zu denen ein Verbrauch gemeldet wurde. */
  meldungen: number;
  /** Eingabe-Tokens als Text (Rollenanweisung, Mitschrift, Regie-Notizen, Werkzeuge). */
  textEin: number;
  /** Eingabe-Tokens als Ton (beide Seiten des bisherigen Gesprächs). */
  audioEin: number;
  /** Ausgabe-Tokens als Text, einschließlich der Denk-Tokens des Modells. */
  textAus: number;
  /** Ausgabe-Tokens als Ton (die Stimme der Rolle). */
  audioAus: number;
  /** Ausgabe-Tokens als Video (Avatar-Probe, 05.12.2026): 6.192 Tokens je Sekunde Sprechzeit; ohne Avatar 0; fehlt bei Läufen vor dem 05.12.2026. */
  videoAus?: number;
  /** Zeit, in der die Verbindung zum Live-Modell stand, in Millisekunden. */
  verbundenMs: number;
  /** Gesprochener Ton der Rolle in Millisekunden. */
  tonAusMs: number;
}

/** Tokens einer einzelnen Meldung des Live-Modells, nach Art getrennt. */
export type LiveVerbrauchMeldung = Pick<LiveVerbrauch, "textEin" | "audioEin" | "textAus" | "audioAus" | "videoAus">;

/** Preise in US-Dollar je 1 Million Tokens. */
export interface LivePreise {
  textEin: number;
  audioEin: number;
  textAus: number;
  audioAus: number;
  /** Video-Ausgabe des Avatars (Preisseite von Google, gelesen am 05.12.2026: 1 Dollar je Million Tokens). */
  videoAus?: number;
}

/** Listenpreis für Gemini 3.8 Live (Preisseite von Google, gelesen am 04.12.2026). */
export const LIVE_PREISE_STANDARD: LivePreise = { textEin: 0.75, audioEin: 3, textAus: 4.5, audioAus: 12, videoAus: 1 };
export const LIVE_PREISE_STAND = "04.12.2026";

/**
 * Preise aus der Umgebung: COACH_LIVE_PREISE = "TextEin,TonEin,TextAus,TonAus" in Dollar je 1 Million Tokens,
 * wahlweise mit einem fünften Wert für die Video-Ausgabe des Avatars.
 * Fehlt die Variable oder ist sie unlesbar, gilt der Listenpreis.
 */
export function livePreise(env: Record<string, string | undefined> = process.env): LivePreise {
  const teile = (env.COACH_LIVE_PREISE ?? "").split(",").map((x) => Number(x.trim().replace(",", ".")));
  if ((teile.length !== 4 && teile.length !== 5) || teile.some((x) => !Number.isFinite(x) || x < 0)) return LIVE_PREISE_STANDARD;
  return { textEin: teile[0], audioEin: teile[1], textAus: teile[2], audioAus: teile[3], videoAus: teile[4] ?? LIVE_PREISE_STANDARD.videoAus };
}

type ModalZahl = { modality?: string | null; tokenCount?: number | null };

/** Was das Live-Modell je Antwort meldet (nur die Felder, die wir lesen). */
export interface LiveUsageRoh {
  promptTokenCount?: number | null;
  responseTokenCount?: number | null;
  toolUsePromptTokenCount?: number | null;
  thoughtsTokenCount?: number | null;
  promptTokensDetails?: ModalZahl[] | null;
  responseTokensDetails?: ModalZahl[] | null;
}

const zahl = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

/**
 * Eine Meldung des Live-Modells nach Text und Ton trennen. Fehlt die Aufteilung, zählt die Eingabe als Text und die
 * Antwort als Ton (so antwortet das Modell). Denk-Tokens und die Eingabe für Werkzeuge zählen zum Text.
 */
export function verbrauchAusMeldung(u: LiveUsageRoh | null | undefined): LiveVerbrauchMeldung | null {
  if (!u) return null;
  const teile = (liste: ModalZahl[] | null | undefined) => {
    let ton = 0;
    let video = 0;
    let rest = 0;
    for (const d of liste ?? []) {
      const art = String(d.modality ?? "").toUpperCase();
      if (art === "AUDIO") ton += zahl(d.tokenCount);
      else if (art === "VIDEO") video += zahl(d.tokenCount);
      else rest += zahl(d.tokenCount);
    }
    return { ton, video, rest, da: Boolean(liste?.length) };
  };
  const ein = teile(u.promptTokensDetails);
  const aus = teile(u.responseTokensDetails);
  const m: LiveVerbrauchMeldung = {
    // Video in der Eingabe gibt es bei uns nicht; käme welches, zählt es wie bisher zum Text.
    textEin: (ein.da ? ein.rest + ein.video : zahl(u.promptTokenCount)) + zahl(u.toolUsePromptTokenCount),
    audioEin: ein.da ? ein.ton : 0,
    textAus: (aus.da ? aus.rest : 0) + zahl(u.thoughtsTokenCount),
    audioAus: aus.da ? aus.ton : zahl(u.responseTokenCount),
    videoAus: aus.da ? aus.video : 0,
  };
  return m.textEin + m.audioEin + m.textAus + m.audioAus + zahl(m.videoAus) > 0 ? m : null;
}

export function leererVerbrauch(): LiveVerbrauch {
  return { meldungen: 0, textEin: 0, audioEin: 0, textAus: 0, audioAus: 0, videoAus: 0, verbundenMs: 0, tonAusMs: 0 };
}

/** Zwei Stände zusammenzählen (frühere Sitzungen desselben Laufs plus die laufende). */
export function verbrauchPlus(a: Partial<LiveVerbrauch> | null | undefined, b: Partial<LiveVerbrauch> | null | undefined): LiveVerbrauch {
  const s = leererVerbrauch();
  for (const k of Object.keys(s) as Array<keyof LiveVerbrauch>) s[k] = zahl(a?.[k]) + zahl(b?.[k]);
  return s;
}

/** Kosten in US-Dollar nach Listenpreis (Schätzung, kein Rechnungsbetrag). */
export function liveKostenUsd(v: Partial<LiveVerbrauch> | null | undefined, preise: LivePreise = LIVE_PREISE_STANDARD): number {
  if (!v) return 0;
  return (
    (zahl(v.textEin) * preise.textEin + zahl(v.audioEin) * preise.audioEin + zahl(v.textAus) * preise.textAus + zahl(v.audioAus) * preise.audioAus + zahl(v.videoAus) * (preise.videoAus ?? LIVE_PREISE_STANDARD.videoAus ?? 0)) /
    1_000_000
  );
}
