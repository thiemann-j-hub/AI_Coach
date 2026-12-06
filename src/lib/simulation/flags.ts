/**
 * Feature-Flags der Gesprächssimulation (Konvention wie RADAR_EMIT: Funktion,
 * String-Vergleich, Default AUS).
 */

/** Schaltet die Simulation frei (API-Routen antworten sonst 503 SIMULATION_DISABLED). */
export function simulationEnabled(): boolean {
  return (process.env.SIMULATION_ENABLED ?? "off").toLowerCase() === "on";
}

/**
 * Dürfen Simulations-Auswertungen als Radar-Messpunkte emittiert werden?
 * Default AUS — Owner-Entscheid steht aus, ob Übungs-Gespräche echte Messpunkte
 * werden (Blueprint §6 SIM-2). Das C1–C10-Scoring wird unabhängig davon erhoben
 * und am Simulations-Doc persistiert, damit beim Flip Historie existiert.
 */
export function simulationRadarEmitEnabled(): boolean {
  return (process.env.SIMULATION_RADAR_EMIT ?? "off").toLowerCase() === "on";
}

/**
 * Sprachmodus „Live“ (Owner-GO 28.10.2026, Register N4-231): Die Persona hört und spricht selbst über
 * Gemini Live in der EU-Mehrfachregion, statt Diktat → Text → Azure-Stimme. Zweiter Sprachweg NEBEN
 * der heutigen Kaskade; ohne Schalter oder bei Fehlern bleibt die Kaskade der Weg.
 *   COACH_LIVE = off (Standard) | all | <Szenario-IDs, kommagetrennt>
 * Rückweg: Variable weglassen.
 */
export function coachLiveScope(env: Record<string, string | undefined> = process.env): "off" | "all" | ReadonlySet<string> {
  const raw = (env.COACH_LIVE ?? "off").trim();
  if (!raw || raw.toLowerCase() === "off") return "off";
  if (raw.toLowerCase() === "all") return "all";
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  return ids.length ? new Set(ids) : "off";
}

export function coachLiveEnabledFor(scenarioId: string, env: Record<string, string | undefined> = process.env): boolean {
  const scope = coachLiveScope(env);
  if (scope === "off") return false;
  if (scope === "all") return true;
  return scope.has(scenarioId);
}

/** Standort der Live-Verarbeitung: Mehrfachregion „eu“ (Host aiplatform.eu.rep.googleapis.com). */
export function coachLiveLocation(env: Record<string, string | undefined> = process.env): string {
  return (env.COACH_LIVE_LOCATION ?? "eu").trim() || "eu";
}

export function coachLiveModel(env: Record<string, string | undefined> = process.env): string {
  return (env.COACH_LIVE_MODEL ?? "gemini-3.8-live").trim() || "gemini-3.8-live";
}

/**
 * Spielbuch (Owner-GO 28.10.2026): Ein starkes Modell (Opus @eu) schreibt VOR dem Gespräch je Szenario ein
 * vertrauliches Spielbuch (Sachkern, erwartete Züge, Öffnungsverlauf), das in die Rollenanweisung wandert —
 * so argumentiert auch das schnelle Gesprächsmodell (Gemini Live / Flash) mit Substanz.
 *   COACH_SPIELBUCH = on (Standard) | off
 */
/**
 * Welle 1 (Owner-GO 30.10.2026, N4-240): Fähigkeiten-Bibliothek mit vier Stufen als Anker der Standard-Szenarien.
 *   COACH_FAEHIGKEITEN = on (Standard) | off  → off = alte Fünfer-Rubrik S1–S5 ohne Gewicht und Grenze.
 */
export function coachFaehigkeitenOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.COACH_FAEHIGKEITEN ?? "on").trim().toLowerCase() !== "off";
}

/**
 * Welle 1: Richter der Auswertung. `gemini` (Standard) = Genkit-Schreibermodell wie bisher; `opus` = Claude Opus @eu
 * über claude-vertex.ts mit Rückfall auf Gemini bei Fehler oder Zeitüberschreitung.
 */
export function coachRichter(env: Record<string, string | undefined> = process.env): "gemini" | "opus" {
  return (env.COACH_RICHTER ?? "gemini").trim().toLowerCase() === "opus" ? "opus" : "gemini";
}

/**
 * Welle 2: Die Rolle beendet das Gespräch selbst (Werkzeug im Live-Modus, Feld im Textweg), wenn eine
 * Endbedingung erfüllt ist. COACH_ENDE = on (Standard) | off.
 */
export function coachEndeOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.COACH_ENDE ?? "on").trim().toLowerCase() !== "off";
}

/**
 * Welle 2: Regie-Beobachter im Hintergrund (Öffnungsstufe je Zug, Notiz an die Rolle). COACH_REGIE = on | off.
 */
export function coachRegieOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.COACH_REGIE ?? "on").trim().toLowerCase() !== "off";
}

/**
 * Sprechpause im Live-Modus: So viele Millisekunden Stille gelten als Ende eines Beitrags.
 * Gemessen am 04.12.2026 mit echtem Ton (Nordskills-Auswertung, Schritt 1a): Googles Voreinstellung liegt bei rund
 * 0,8 Sekunden, die Rolle setzte dann in Denkpausen ab etwa 1,2 Sekunden ein. Die Antwort kommt rund 0,55 Sekunden
 * nach Ablauf der Stille; jede Zehntelsekunde mehr Geduld wartet also bei jeder Antwort mit.
 *   COACH_LIVE_STILLE_MS = 1200 (Standard) | 300 bis 3000 | google (Voreinstellung von Google)
 */
export const LIVE_STILLE_STANDARD_MS = 1200;
export function coachLiveStilleMs(env: Record<string, string | undefined> = process.env): number | null {
  const raw = (env.COACH_LIVE_STILLE_MS ?? "").trim().toLowerCase();
  if (!raw) return LIVE_STILLE_STANDARD_MS;
  if (raw === "google") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return LIVE_STILLE_STANDARD_MS;
  return Math.min(3000, Math.max(300, Math.round(n)));
}

/**
 * Freie Rolle (06.12.2026, Owner-Befund nach dem Vergleich mit Nordskills): Die Rolle zog ihr Drehbuch durch und
 * ging nicht auf das Gesagte ein. In der freien Fassung bekommt sie eine kurze Beschreibung von Person und Lage
 * (ohne Spielbuch, ohne fertige Sätze, ohne Zwischenrufe der Spielleitung) und die Regel, zuerst auf das Gesagte
 * einzugehen. Die Spielleitung beobachtet weiter für die Auswertung. Die Fassung wird beim Start am Lauf vermerkt.
 *   COACH_ROLLE = admin (Standard: nur Betreiber-Konten) | on (alle) | off (niemand)
 */
export function coachRolleFrei(istBetreiber: boolean, env: Record<string, string | undefined> = process.env): boolean {
  const raw = (env.COACH_ROLLE ?? "admin").trim().toLowerCase();
  if (raw === "on") return true;
  if (raw === "off") return false;
  return istBetreiber;
}

/**
 * Lange Rolle (06.12.2026, Blueprint Nachtrag 2 und 3): Rollenspiele mit der Rolle als Fließtext nach Art des
 * Assessment-Centers, gespielt von Claude Sonnet, gesprochen über die Kette Spracherkennung → Sonnet → Stimme.
 *   COACH_LANGROLLE = admin (Standard: nur Betreiber-Konten sehen und starten sie) | on (alle) | off (niemand)
 */
export function coachLangrolle(istBetreiber: boolean, env: Record<string, string | undefined> = process.env): boolean {
  const raw = (env.COACH_LANGROLLE ?? "admin").trim().toLowerCase();
  if (raw === "on") return true;
  if (raw === "off") return false;
  return istBetreiber;
}

/** Modell der langen Rolle. COACH_ROLLE_MODEL, Standard claude-sonnet-5-5 (EU-Mehrfachregion wie der Richter). */
export function coachRolleModel(env: Record<string, string | undefined> = process.env): string {
  return (env.COACH_ROLLE_MODEL ?? "").trim() || "claude-sonnet-5-5";
}

export function coachSpielbuchOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.COACH_SPIELBUCH ?? "on").trim().toLowerCase() !== "off";
}

/**
 * Welle 4 (Owner-GO 30.10.2026): „Mein echtes Gespräch vorbereiten“ — Lernende beschreiben Anlass und Gegenüber,
 * der Generator baut ein privates Szenario (eigene Partition, 30 Tage, 1 Credit). COACH_VORBEREITEN = on | off.
 */
export function coachVorbereitenOn(env: Record<string, string | undefined> = process.env): boolean {
  return (env.COACH_VORBEREITEN ?? "on").trim().toLowerCase() !== "off";
}
