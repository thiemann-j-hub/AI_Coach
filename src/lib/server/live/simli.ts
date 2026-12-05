import "server-only";

/**
 * Avatar-Probe, zweiter Weg (Owner am 05.12.2026): Sitzung bei Simli anlegen.
 *
 * Der Schlüssel `SIMLI_API_KEY` bleibt auf dem Server. Der Browser bekommt nur die Sitzungskarte von Simli (gilt
 * fünf Minuten, eine Sitzung), mit der er sich dort verbindet. An Simli geht hier nur das gewählte Gesicht und die
 * Dauer der Sitzung, nichts über die Person und nichts aus dem Gespräch.
 * Schnittstelle laut Anleitung von Simli (gelesen am 05.12.2026): POST /compose/token mit dem Schlüssel in der
 * Kopfzeile `x-simli-api-key`, Antwort `{ session_token, warnings }`.
 */
export const SIMLI_URL = "https://api.simli.ai";
/** Längste Sitzung: wie die längste Live-Verbindung des Relais (30 Minuten). */
export const SIMLI_SITZUNG_MAX_S = 1800;
/** So lange darf die Rolle schweigen (Coach-Pause, langer eigener Beitrag), bevor Simli die Sitzung beendet. */
export const SIMLI_STILLE_MAX_S = 600;

export type SimliSitzung = { ok: true; sessionToken: string } | { ok: false; status: number; grund: string };

export async function simliSitzung(
  faceId: string,
  opts: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<SimliSitzung> {
  const schluessel = ((opts.env ?? process.env).SIMLI_API_KEY ?? "").trim();
  if (!schluessel) return { ok: false, status: 503, grund: "nicht eingerichtet" };
  const holen = opts.fetchImpl ?? fetch;
  try {
    const res = await holen(`${SIMLI_URL}/compose/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-simli-api-key": schluessel },
      // handleSilence: Der Ton der Rolle kommt in Schüben; die Pausen dazwischen füllt Simli selbst.
      body: JSON.stringify({ faceId, handleSilence: true, maxSessionLength: SIMLI_SITZUNG_MAX_S, maxIdleTime: SIMLI_STILLE_MAX_S }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 8000),
    });
    if (!res.ok) {
      // Simli nennt den Grund im Feld `detail` (z. B. FACE_NOT_ALLOWED). Mehr als das geht nicht ins Protokoll.
      const text = await res.text().catch(() => "");
      let grund = "";
      try {
        grund = String((JSON.parse(text) as { detail?: unknown }).detail ?? "");
      } catch {
        /* keine JSON-Antwort */
      }
      return { ok: false, status: res.status, grund: grund.slice(0, 120) || `HTTP ${res.status}` };
    }
    const j = (await res.json().catch(() => null)) as { session_token?: unknown } | null;
    const token = typeof j?.session_token === "string" ? j.session_token : "";
    if (!token) return { ok: false, status: 502, grund: "Antwort ohne Sitzungskarte" };
    return { ok: true, sessionToken: token };
  } catch (e) {
    return { ok: false, status: 504, grund: e instanceof Error ? e.name : "Fehler" };
  }
}
