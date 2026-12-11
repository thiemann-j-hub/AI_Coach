import "server-only";
import { GoogleAuth } from "google-auth-library";

/**
 * Claude über Vertex AI (rawPredict) — das starke Modell des Coaches für Arbeit VOR dem Gespräch
 * (Spielbuch, N4-231 Talker-Reasoner-Muster). Im Gespräch selbst spricht Gemini Live / Flash.
 *
 * Vorbild: Studio `ki-claude.ts` (Richter auf Opus @eu seit 27.10.2026). Dienstkonto aus
 * GOOGLE_SA_KEY_JSON, Projekt VERTEX_PROJECT (beide liegen am Coach schon für Gemini Live).
 *   COACH_SPIELBUCH_MODEL   Standard claude-opus-5-5
 *   COACH_SPIELBUCH_REGION  Standard eu (Mehrfachregion, Host aiplatform.eu.rep.googleapis.com)
 * Druckt und loggt nie Schlüssel oder Token.
 */
type Env = Record<string, string | undefined>;

export const CLAUDE_MODEL_DEFAULT = "claude-opus-5-5";
export const CLAUDE_REGION_DEFAULT = "eu";

export function claudeVertexConfigured(env: Env = process.env): boolean {
  return Boolean((env.VERTEX_PROJECT ?? "").trim()) && Boolean((env.GOOGLE_SA_KEY_JSON ?? "").trim());
}

export const claudeModel = (env: Env = process.env): string => (env.COACH_SPIELBUCH_MODEL ?? "").trim() || CLAUDE_MODEL_DEFAULT;
export const claudeRegion = (env: Env = process.env): string => (env.COACH_SPIELBUCH_REGION ?? "").trim() || CLAUDE_REGION_DEFAULT;

export function claudeHost(region: string): string {
  if (region === "eu" || region === "us") return `aiplatform.${region}.rep.googleapis.com`;
  if (region === "global") return "aiplatform.googleapis.com";
  return `${region}-aiplatform.googleapis.com`;
}

let auth: GoogleAuth | undefined;
async function accessToken(): Promise<string> {
  if (!auth) {
    const raw = (process.env.GOOGLE_SA_KEY_JSON ?? "").trim();
    if (!raw) throw new Error("GOOGLE_SA_KEY_JSON fehlt (Claude über Vertex)");
    let credentials: Record<string, unknown>;
    try {
      credentials = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new Error("GOOGLE_SA_KEY_JSON ist kein gültiges JSON");
    }
    auth = new GoogleAuth({ credentials, scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
  }
  const client = await auth.getClient();
  const t = await client.getAccessToken();
  const token = typeof t === "string" ? t : t?.token;
  if (!token) throw new Error("Kein Zugangstoken für Vertex erhalten");
  return token;
}

/**
 * Avatar-Probe (05.12.2026): Zugangs-Kopfzeile des Dienstkontos für einen weiteren Vertex-Anschluss desselben
 * Projekts (Live Avatar über einen rohen WebSocket, src/lib/server/live/live-avatar.ts). Die Kopfzeile entsteht nur
 * hier (Leitplanke in credits/cs-credential.test.ts); der Aufrufer reicht sie durch und protokolliert sie nie.
 */
export async function vertexZugangsKopf(): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await accessToken()}` };
}

export interface ClaudeReply {
  text: string;
  tokens: { prompt?: number; output?: number };
  model: string;
  region: string;
  ms: number;
}

/**
 * Eine Nachricht an Claude, Antwort als Text. Denken adaptiv (Modell-Standard). Bei 429/5xx ein zweiter
 * Versuch nach kurzer Pause; sonst wirft die Funktion (Aufrufer entscheiden, ob sie ohne Ergebnis weiterlaufen).
 */
export async function claudeMessage(p: {
  system: string;
  user: string;
  maxTokens?: number;
  model?: string;
  region?: string;
  signal?: AbortSignal;
}): Promise<ClaudeReply> {
  const model = p.model ?? claudeModel();
  const region = p.region ?? claudeRegion();
  const project = (process.env.VERTEX_PROJECT ?? "").trim();
  if (!project) throw new Error("VERTEX_PROJECT fehlt (Claude über Vertex)");
  const url = `https://${claudeHost(region)}/v1/projects/${project}/locations/${region}/publishers/anthropic/models/${model}:rawPredict`;
  const body = JSON.stringify({
    anthropic_version: "vertex-2023-10-16",
    max_tokens: p.maxTokens ?? 4096,
    system: p.system,
    messages: [{ role: "user", content: [{ type: "text", text: p.user }] }],
    thinking: { type: "adaptive" },
  });
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const t0 = Date.now();
    const token = await accessToken();
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body,
      signal: p.signal,
    });
    const raw = await res.text();
    if (res.ok) {
      const j = JSON.parse(raw) as {
        content?: Array<{ type: string; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = (j.content ?? [])
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text as string)
        .join("\n")
        .trim();
      return { text, tokens: { prompt: j.usage?.input_tokens, output: j.usage?.output_tokens }, model, region, ms: Date.now() - t0 };
    }
    lastError = `HTTP ${res.status}: ${raw.replace(/\s+/g, " ").slice(0, 200)}`;
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === 2) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Claude ${model}@${region}: ${lastError}`);
}

export interface ClaudeStromErgebnis {
  text: string;
  /** Erstes Textstück nach so vielen Millisekunden (null: es kam kein Text). */
  ersterTextMs: number | null;
  ms: number;
  stop: string;
  tokens: { prompt?: number; cacheLesen?: number; cacheSchreiben?: number; output?: number };
  model: string;
  region: string;
}

/**
 * Gestreamte Antwort im laufenden Gespräch (06.12.2026, lange Rolle): Claude antwortet als Wechselrede, der Text
 * kommt stückweise über `onText`. Die Anweisung trägt eine Cache-Marke, damit die lange Rolle ab dem zweiten Zug
 * nicht neu verrechnet und schneller gelesen wird. Kein Denken vor der Antwort (bei Sonnet 5.5: `between_tools`
 * mit geringem Aufwand; ganz abschalten lässt es sich dort nicht). Bei 429/5xx VOR dem ersten Text ein zweiter
 * Versuch; danach wirft die Funktion.
 */
/**
 * PURE (getestet): Anfragekörper des Stroms. Mit `mitCache` tragen die Anweisung und der letzte Beitrag eine
 * Cache-Marke; ohne sie geht dieselbe Anfrage ohne Zwischenspeicher hinaus.
 */
export function stromKoerper(
  p: { system: string; messages: Array<{ role: "user" | "assistant"; content: string }>; maxTokens?: number },
  mitCache: boolean
): Record<string, unknown> {
  const marke = mitCache ? { cache_control: { type: "ephemeral" } } : {};
  return {
    anthropic_version: "vertex-2023-10-16",
    max_tokens: p.maxTokens ?? 600,
    stream: true,
    system: [{ type: "text", text: p.system, ...marke }],
    // 08.12.2026: zweite Cache-Marke am letzten Beitrag. So wird ab dem nächsten Zug auch der bisherige Verlauf aus
    // dem Cache gelesen statt jedes Mal voll verrechnet (langes Gespräch: der Verlauf ist der größte Posten).
    messages: p.messages.map((m, i) =>
      mitCache && i === p.messages.length - 1 ? { role: m.role, content: [{ type: "text", text: m.content, ...marke }] } : m
    ),
    thinking: { type: "between_tools" },
    output_config: { effort: "low" },
  };
}

/**
 * PURE (getestet): Lehnt Vertex die Anfrage nur wegen der Cache-Marken ab? Beobachtet am 11.12.2026 in sechs von
 * zehn Probeläufen, jeweils über eine Minute lang: HTTP 400 „Prompt caching has been disabled for this
 * organization. Please try again without the cache_control …“. Dieselbe Anfrage ohne Marken geht durch.
 */
export function cacheAbgelehnt(status: number, roh: string): boolean {
  return status === 400 && /cache_control|prompt caching/i.test(roh);
}

export async function claudeStrom(p: {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  model: string;
  maxTokens?: number;
  region?: string;
  signal?: AbortSignal;
  onText?(stueck: string): void;
}): Promise<ClaudeStromErgebnis> {
  const region = p.region ?? claudeRegion();
  const project = (process.env.VERTEX_PROJECT ?? "").trim();
  if (!project) throw new Error("VERTEX_PROJECT fehlt (Claude über Vertex)");
  const url = `https://${claudeHost(region)}/v1/projects/${project}/locations/${region}/publishers/anthropic/models/${p.model}:streamRawPredict`;
  // 11.12.2026: Lehnt Vertex die Cache-Marken ab, geht dieselbe Anfrage sofort ohne sie hinaus. Die Rolle antwortet
  // dann trotzdem, nur ohne Zwischenspeicher (teurer und etwas langsamer); im Gespräch bliebe sie sonst stumm.
  let mitCache = true;
  let lastError = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    const t0 = Date.now();
    const token = await accessToken();
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(stromKoerper(p, mitCache)),
      signal: p.signal,
    });
    if (!res.ok || !res.body) {
      const raw = await res.text().catch(() => "");
      lastError = `HTTP ${res.status}: ${raw.replace(/\s+/g, " ").slice(0, 200)}`;
      if (mitCache && cacheAbgelehnt(res.status, raw)) {
        mitCache = false;
        attempt--;
        continue;
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === 3) break;
      await new Promise((r) => setTimeout(r, 1500 * attempt));
      continue;
    }
    let text = "";
    let ersterTextMs: number | null = null;
    let stop = "";
    let usage: { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; output_tokens?: number } = {};
    let puffer = "";
    const dec = new TextDecoder();
    for await (const stueck of res.body as unknown as AsyncIterable<Uint8Array>) {
      puffer += dec.decode(stueck, { stream: true });
      let i: number;
      while ((i = puffer.indexOf("\n")) >= 0) {
        const zeile = puffer.slice(0, i).trim();
        puffer = puffer.slice(i + 1);
        if (!zeile.startsWith("data:")) continue;
        let ev: {
          type?: string;
          message?: { usage?: typeof usage };
          usage?: typeof usage;
          delta?: { type?: string; text?: string; stop_reason?: string };
        };
        try {
          ev = JSON.parse(zeile.slice(5));
        } catch {
          continue;
        }
        if (ev.type === "message_start" && ev.message?.usage) usage = { ...usage, ...ev.message.usage };
        if (ev.type === "message_delta") {
          if (ev.delta?.stop_reason) stop = ev.delta.stop_reason;
          if (ev.usage) usage = { ...usage, ...ev.usage };
        }
        if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
          if (ersterTextMs == null) ersterTextMs = Date.now() - t0;
          text += ev.delta.text;
          p.onText?.(ev.delta.text);
        }
      }
    }
    return {
      text: text.trim(),
      ersterTextMs,
      ms: Date.now() - t0,
      stop,
      tokens: {
        prompt: usage.input_tokens,
        cacheLesen: usage.cache_read_input_tokens,
        cacheSchreiben: usage.cache_creation_input_tokens,
        output: usage.output_tokens,
      },
      model: p.model,
      region,
    };
  }
  throw new Error(`Claude ${p.model}@${region}: ${lastError}`);
}

/**
 * Strukturierte Antwort (Welle 1, Richter): Claude bekommt ein Werkzeug mit dem gegebenen JSON-Schema.
 * Erzwungener Aufruf (tool_choice tool/any) ist bei Opus 5.5 mit Denken nicht erlaubt (HTTP 400, 30.10.),
 * deshalb: Werkzeug angeboten + Anweisung; kommt kein Werkzeugaufruf, wird der Text als JSON gelesen.
 * Denken adaptiv; ein zweiter Versuch bei 429/5xx wie bei claudeMessage.
 */
export async function claudeStructured<T = unknown>(p: {
  system: string;
  user: string;
  /** JSON-Schema (Draft 7 / OpenAPI-3-Stil) des erwarteten Objekts. */
  schema: Record<string, unknown>;
  toolName?: string;
  maxTokens?: number;
  model?: string;
  region?: string;
  signal?: AbortSignal;
}): Promise<{ data: T; tokens: { prompt?: number; output?: number }; model: string; region: string; ms: number }> {
  const model = p.model ?? claudeModel();
  const region = p.region ?? claudeRegion();
  const toolName = p.toolName ?? "ergebnis";
  const project = (process.env.VERTEX_PROJECT ?? "").trim();
  if (!project) throw new Error("VERTEX_PROJECT fehlt (Claude über Vertex)");
  const url = `https://${claudeHost(region)}/v1/projects/${project}/locations/${region}/publishers/anthropic/models/${model}:rawPredict`;
  const body = JSON.stringify({
    anthropic_version: "vertex-2023-10-16",
    max_tokens: p.maxTokens ?? 8192,
    system: p.system,
    messages: [{ role: "user", content: [{ type: "text", text: p.user }] }],
    tools: [{ name: toolName, description: "Liefert das Ergebnis in genau dieser Struktur.", input_schema: p.schema }],
    tool_choice: { type: "auto" },
    thinking: { type: "adaptive" },
  });
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const t0 = Date.now();
    const token = await accessToken();
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body,
      signal: p.signal,
    });
    const raw = await res.text();
    if (res.ok) {
      const j = JSON.parse(raw) as {
        content?: Array<{ type: string; name?: string; input?: unknown; text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
        stop_reason?: string;
      };
      const use = (j.content ?? []).find((b) => b.type === "tool_use" && b.name === toolName);
      let data: unknown = use?.input;
      if (data == null) {
        // Kein Werkzeugaufruf: den Text als JSON lesen (Zaun und Vortext entfernen).
        const text = (j.content ?? []).filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text as string).join("\n").trim();
        const fenced = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
        const body = fenced ? fenced[1] : text;
        const start = body.indexOf("{");
        const end = body.lastIndexOf("}");
        if (start < 0 || end <= start) throw new Error(`Claude ${model}@${region}: weder Werkzeugaufruf noch JSON in der Antwort (stop_reason ${j.stop_reason ?? "?"})`);
        data = JSON.parse(body.slice(start, end + 1));
      }
      return { data: data as T, tokens: { prompt: j.usage?.input_tokens, output: j.usage?.output_tokens }, model, region, ms: Date.now() - t0 };
    }
    lastError = `HTTP ${res.status}: ${raw.replace(/\s+/g, " ").slice(0, 200)}`;
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === 2) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`Claude ${model}@${region}: ${lastError}`);
}
