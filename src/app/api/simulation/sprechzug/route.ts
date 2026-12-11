import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ersteSaetze, hatLangeRolle, rolleLangAntwort, type RolleZeitSignal } from "@/ai/flows/simulation-rolle-lang";
import { requireAuth } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { azureTtsConfigured, synthesizeTtsMp3 } from "@/lib/server/azure-tts";
import { checkAndConsumeBudget, estimateTokens } from "@/lib/server/cost-cap";
import { kiSchalterBlockt } from "@/lib/server/credits/entitlement";
import { getApiMessages } from "@/lib/server/get-request-locale";
import { aiErrorResponse } from "@/lib/server/request-id";
import { getScenarioForUser } from "@/lib/server/scenario-store";
import {
  SIM_MAX_TURN_CHARS,
  SIM_MAX_USER_TURNS,
  SIM_TIME_WARN_FRACTION,
  countUserTurns,
  getSimulation,
  updateSimulation,
  type SimulationDoc,
} from "@/lib/server/simulation-store";
import { zaehlpunkt } from "@/lib/server/trichter";
import { simulationEnabled } from "@/lib/simulation/flags";
import { DEFAULT_PERSONA_VOICE } from "@/lib/simulation/types";
import { gespraechsZeitMs, pauseSetzen } from "@/lib/simulation/zeit";
import { logger } from "@/lib/logger";

/**
 * POST /api/simulation/sprechzug — ein gesprochener Gesprächszug über die Kette (06.12.2026, Blueprint 7.4).
 *
 * Die Spracherkennung läuft im Browser (Azure, Westeuropa). Hier kommt der erkannte Beitrag an; Claude Sonnet
 * antwortet gestreamt mit der langen Rolle, und jeder fertige Satz geht sofort an die Azure-Stimme und als Ereignis
 * zum Browser. Antwort: `text/event-stream` mit
 *   { t: "satz", i, text }          der Satz als Text (für die Mitschrift)
 *   { t: "ton", i, b64 | fehlt }    der Satz als MP3 (in Satzreihenfolge)
 *   { t: "fertig", reply, turnCount, userTurnsLeft, timeUp }
 *   { t: "fehler" }
 * Fehler VOR der ersten Zeile kommen als gewöhnliche JSON-Antwort mit den Codes der Zug-Route.
 *
 * `gehoertSaetze` (S31 für die Kette): Hat die Person die vorige Antwort unterbrochen, nennt der Browser, wie viele
 * Sätze zu hören waren. Dann wird die vorige Antwort im Verlauf auf diese Sätze gekürzt, bevor die Rolle antwortet:
 * Im Verlauf steht nur, was zu hören war.
 *
 * Nur für Rollenspiele mit langer Rolle. Die anderen sprechen weiter über das Live-Modell.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const requestSchema = z.object({
  simId: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9-]+$/),
  message: z.string().min(1).max(SIM_MAX_TURN_CHARS),
  /** false: nur Text, kein Ton (Ton der Rolle aus). */
  ton: z.boolean().optional(),
  gehoertSaetze: z.number().int().min(0).max(50).optional(),
});

function zugSperre(doc: SimulationDoc, maxBeitraege: number): NextResponse | null {
  if (doc.status !== "active") return NextResponse.json({ ok: false, code: "ALREADY_FINISHED" }, { status: 409 });
  if (doc.closedByTime) return NextResponse.json({ ok: false, code: "TIME_UP" }, { status: 409 });
  if (doc.closedByPersona) return NextResponse.json({ ok: false, code: "ENDED", ende: doc.closedByPersona }, { status: 409 });
  if (countUserTurns(doc.turns) >= maxBeitraege) return NextResponse.json({ ok: false, code: "TURN_LIMIT" }, { status: 409 });
  return null;
}

export async function POST(req: NextRequest) {
  if (!simulationEnabled()) return NextResponse.json({ ok: false, code: "SIMULATION_DISABLED" }, { status: 503 });
  const auth = await requireAuth(req);
  if (auth instanceof NextResponse) return auth;
  const rl = checkRateLimit(`sim-turn:${auth.uid}`, 30, 60_000, getApiMessages(req).rateLimited);
  if (rl) return rl;
  const ki = await kiSchalterBlockt("/api/simulation/sprechzug");
  if (ki) return ki;

  try {
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
    const d = parsed.data;
    const doc = await getSimulation(auth.uid, d.simId);
    if (!doc) return NextResponse.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
    const scenario = await getScenarioForUser(auth.uid, doc.scenarioId, auth.oid);
    if (!scenario) return NextResponse.json({ ok: false, code: "UNKNOWN_SCENARIO" }, { status: 410 });
    if (!hatLangeRolle(scenario)) return NextResponse.json({ ok: false, code: "NOT_AVAILABLE" }, { status: 400 });
    const maxBeitraege = scenario.maxUserTurns ?? SIM_MAX_USER_TURNS;
    const gesperrt = zugSperre(doc, maxBeitraege);
    if (gesperrt) return gesperrt;

    const eingangMs = Date.now();
    const limitMs = scenario.durationMin * 60_000;
    const elapsedMs = gespraechsZeitMs(doc, eingangMs);
    let timeSignal: RolleZeitSignal | undefined;
    if (elapsedMs >= limitMs) timeSignal = "farewell";
    else if (elapsedMs >= limitMs * SIM_TIME_WARN_FRACTION && !doc.timeWarned) timeSignal = "closing";

    const budget = await checkAndConsumeBudget({
      uid: auth.uid,
      email: auth.email,
      estimatedTokens: estimateTokens(doc.turns.map((t) => t.text).join("\n"), d.message),
    });
    if (!budget.allowed && budget.response) return budget.response;

    // Nur was zu hören war: die unterbrochene vorige Antwort für diesen Zug kürzen (gespeichert wird es unten).
    const turns = doc.turns.map((t) => ({ ...t }));
    let gekuerzt: string | null = null;
    const letzte = turns[turns.length - 1];
    if (typeof d.gehoertSaetze === "number" && letzte?.role === "persona" && turns.length > 1) {
      gekuerzt = ersteSaetze(letzte.text, d.gehoertSaetze);
      if (gekuerzt && gekuerzt !== letzte.text) letzte.text = gekuerzt + " …";
      else if (!gekuerzt) turns.pop();
      else gekuerzt = null;
    }
    const vorigeEntfaellt = typeof d.gehoertSaetze === "number" && d.gehoertSaetze === 0 && letzte?.role === "persona" && doc.turns.length > 1;

    const mitTon = d.ton !== false && azureTtsConfigured();
    const voice = scenario.persona.voice ?? DEFAULT_PERSONA_VOICE;
    const locale = doc.convoLocale ?? scenario.locale;
    const now = new Date().toISOString();
    const enc = new TextEncoder();
    const abbruch = new AbortController();
    req.signal.addEventListener("abort", () => abbruch.abort(), { once: true });

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let offen = true;
        const sende = (o: Record<string, unknown>) => {
          if (!offen) return;
          try {
            controller.enqueue(enc.encode(`data: ${JSON.stringify(o)}\n\n`));
          } catch {
            offen = false;
          }
        };
        const gesendet: string[] = [];
        let tonKette: Promise<void> = Promise.resolve();
        let reply = "";
        let fehler: unknown = null;
        try {
          const r = await rolleLangAntwort({
            scenario,
            turns,
            userMessage: d.message,
            convoLocale: doc.convoLocale,
            hardness: doc.hardness,
            timeSignal,
            signal: abbruch.signal,
            onSatz: (text, i) => {
              gesendet.push(text);
              sende({ t: "satz", i, text });
              if (!mitTon) return;
              // Jeder Satz geht sofort zur Stimme; die Tonstücke gehen in Satzreihenfolge zum Browser.
              const mp3 = synthesizeTtsMp3({ text, voice, locale }).catch((e) => {
                logger.apiError("/api/simulation/sprechzug tts", e, { simId: d.simId });
                return null;
              });
              tonKette = tonKette.then(async () => {
                const ton = await mp3;
                if (abbruch.signal.aborted) return;
                sende(ton ? { t: "ton", i, b64: Buffer.from(ton).toString("base64") } : { t: "ton", i, fehlt: true });
              });
            },
          });
          reply = r.reply;
          logger.api("/api/simulation/sprechzug", "antwort", {
            uid: auth.uid,
            simId: d.simId,
            ersterTextMs: r.strom.ersterTextMs,
            ms: r.strom.ms,
            ein: r.strom.tokens.prompt ?? 0,
            cacheLesen: r.strom.tokens.cacheLesen ?? 0,
            cacheSchreiben: r.strom.tokens.cacheSchreiben ?? 0,
            aus: r.strom.tokens.output ?? 0,
          });
        } catch (e) {
          fehler = e;
          // Abgebrochen (die Person redet hinein oder hat die Seite verlassen): Es zählt, was schon unterwegs war.
          reply = gesendet.join(" ");
        }
        await tonKette.catch(() => {});

        // Speichern am frischen Lauf (wie die Zug-Route, Paket 2 C3): Ein beendeter Lauf bleibt beendet.
        const antwortTs = new Date().toISOString();
        let sperre = null as NextResponse | null;
        let erstesWort = false;
        // Auch ein abgebrochener Zug ohne Antwort wird gespeichert: Der Beitrag der Person ist gesagt.
        const saved = reply || !fehler || abbruch.signal.aborted
          ? await updateSimulation(auth.uid, d.simId, (lauf) => {
              sperre = zugSperre(lauf, maxBeitraege);
              if (sperre) return false;
              erstesWort = countUserTurns(lauf.turns) === 0;
              const vorige = lauf.turns[lauf.turns.length - 1];
              if (vorige?.role === "persona" && lauf.turns.length > 1) {
                if (vorigeEntfaellt) lauf.turns.pop();
                else if (gekuerzt) vorige.text = gekuerzt + " …";
              }
              lauf.turns.push({ role: "user", text: d.message, ts: now, gesprochen: true });
              if (reply) lauf.turns.push({ role: "persona", text: reply, ts: antwortTs });
              pauseSetzen(lauf, false, eingangMs);
              if (timeSignal === "closing") lauf.timeWarned = true;
              if (timeSignal === "farewell" && reply && !fehler) lauf.closedByTime = true;
            }).catch((e) => {
              logger.apiError("/api/simulation/sprechzug speichern", e, { simId: d.simId });
              return null;
            })
          : null;
        if (fehler && !abbruch.signal.aborted) {
          logger.apiError("/api/simulation/sprechzug", fehler, { simId: d.simId });
          sende({ t: "fehler" });
        } else if (saved && !sperre) {
          if (erstesWort) zaehlpunkt("erstes_wort", scenario.id, "sprechen");
          sende({
            t: "fertig",
            reply,
            turnCount: saved.turns.length,
            userTurnsLeft: maxBeitraege - countUserTurns(saved.turns),
            timeUp: saved.closedByTime === true,
          });
        } else if (!abbruch.signal.aborted) {
          sende({ t: "fehler" });
        }
        offen = false;
        try {
          controller.close();
        } catch {
          /* schon zu */
        }
      },
      cancel() {
        abbruch.abort();
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (err) {
    return aiErrorResponse(err, req, "/api/simulation/sprechzug");
  }
}
