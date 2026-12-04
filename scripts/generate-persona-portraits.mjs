// D4 — statische Persona-Porträts über die freigegebene fal.ai-Pipeline
// (Blueprint COACH-DEBRIEF-BLUEPRINT.md: »statische Porträts je Persona (fal,
// einmalig) statt Video«). Erzeugt je Szenario EIN fotorealistisches
// Business-Porträt einer ERFUNDENEN Person und legt es unter
// public/personas/<scenarioId>.jpg ab. Einmal-Skript; existierende Dateien
// werden übersprungen (Kosten-Schutz).
//
//   FAL_KEY="<key>" node scripts/generate-persona-portraits.mjs
//
// Modell: fal-ai/nano-banana (bewährt aus der Video-Pipeline P1/P2).

import { writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const KEY = process.env.FAL_KEY ?? process.env.FAL_API_KEY;
if (!KEY) { console.error("FAL_KEY fehlt"); process.exit(1); }

const OUT_DIR = join(process.cwd(), "public", "personas");
mkdirSync(OUT_DIR, { recursive: true });

const BASE_STYLE =
  "Photorealistic corporate headshot portrait, fictional person, " +
  "soft natural office lighting, shallow depth of field, neutral modern " +
  "office background softly blurred, looking at camera with subtle " +
  "professional expression, high detail, 85mm lens look. No text, no logos.";

const PERSONAS = [
  { id: "sim-coaching-morgan", prompt: "Woman in her early 30s, warm open smile, energetic, shoulder-length brown hair, smart-casual blazer over blouse." },
  { id: "sim-peer-lang", prompt: "Man in his mid 50s, reserved serious expression, short grey hair, rimless glasses, engineer vibe, plain dark polo shirt under a work jacket." },
  { id: "sim-critique-vance", prompt: "Person in their mid 40s, sharp intelligent gaze, slight ironic half-smile, dark short hair, black turtleneck, IT-leader vibe." },
  { id: "sim-azubi-roth", prompt: "Young man about 20, confident charming grin, modern short haircut, casual hoodie over t-shirt, apprentice vibe." },
  { id: "sim-performance-reed", prompt: "Man in his early 40s, calm precise expression, neatly combed hair, light-blue shirt, analytical office-professional vibe." },
  { id: "sim-merge-brandt", prompt: "Man around 45, composed friendly-but-firm expression, short dark hair with first grey, navy sweater over collared shirt, seasoned project-manager vibe." },
  { id: "sim-peer-falk", prompt: "Man of 52, polished confident presence, well-groomed silver-streaked hair, tailored suit jacket without tie, slight knowing smile, senior sales-executive vibe." },
  { id: "sim-appraisal-stone", prompt: "Man of 37, athletic, direct confident look, short styled hair, fitted business shirt with rolled-up sleeves, top-performer sales-manager vibe." },
  // Welle 3 (30.10.2026): sechs neue Standard-Szenarien + Toni Faber. Varianten teilen das Porträt des Grundszenarios.
  { id: "sim-cold-kessler", prompt: "Woman in her late 40s, sharp attentive gaze, no smile, dark hair in a neat low bun, thin-framed glasses, dark blazer, senior retail buyer vibe." },
  { id: "sim-discovery-weber", prompt: "Man in his early 40s, calm analytical expression, short brown hair, light stubble, grey crew-neck sweater over a collared shirt, category-manager vibe." },
  { id: "sim-complaint-hartmann", prompt: "Woman in her late 30s, determined slightly impatient expression, blonde hair tied back, store-manager fleece vest over a white shirt, supermarket office background." },
  { id: "sim-media-vogt", prompt: "Woman in her early 30s, alert curious expression, auburn shoulder-length hair, headphones around her neck, dark casual jacket, radio-studio background softly blurred." },
  { id: "sim-promotion-albrecht", prompt: "Woman in her mid 30s, thoughtful quiet expression with a faint smile, dark hair in a ponytail, white lab coat over a blouse, laboratory background softly blurred." },
  { id: "sim-disengaged-keller", prompt: "Man in his late 30s, tired withdrawn expression, looking slightly past the camera, short dark-blond hair, plain dark polo shirt, logistics office background." },
  // Kundenszenarien im Owner-Workspace (31.10.2026, Owner-Wunsch): feste ws-Ids, deshalb auch hier statische Porträts.
  { id: "ws-hr-pitch-mittelstand", prompt: "Woman in her mid 40s, attentive and slightly reserved expression, dark-blonde shoulder-length hair, light grey blazer over a white top, HR-director vibe, modern mid-sized company office softly blurred." },
  { id: "sim-price-faber", prompt: "Man in his late 40s, friendly but firm expression, short grey-blond hair, light-blue shirt under a navy jacket, packaging-industry sales vibe, northern German office background." },
  // Welle 4 (04.12.2026): sechs neue Standard-Szenarien.
  { id: "sim-feedback-jansen", prompt: "Woman in her early 30s, quiet attentive expression with a cautious faint smile, light-brown hair in a loose low ponytail, plain knit cardigan over a light blouse, food product-development test kitchen in a European company softly blurred in the background." },
  { id: "sim-upward-rieger", prompt: "Man in his mid 40s, friendly energetic expression, short dark-blond hair, light stubble, white shirt with rolled-up sleeves, no tie, hands-on department-head vibe, busy European office softly blurred." },
  { id: "sim-peer-niemann", prompt: "Man in his late 40s, calm reserved slightly tired expression, short greying brown hair, plain grey polo shirt under an open white lab coat, quality-control laboratory of a European food plant softly blurred." },
  { id: "sim-handover-sommer", prompt: "Woman in her late 20s, open lively smile, shoulder-length dark wavy hair, mustard-yellow sweater, junior product-manager vibe, modern open-plan European office softly blurred." },
  { id: "sim-feedback-kroll", prompt: "Man in his mid 30s, confident quick-witted grin, short dark hair, trimmed beard, navy blazer over a plain t-shirt, product-manager vibe, modern European office softly blurred." },
  { id: "sim-price-marten", prompt: "Woman in her late 40s, calm friendly but exacting expression, shoulder-length dark-blonde hair, small earrings, tailored dark-green blazer, purchasing-director vibe, modern European office softly blurred." },
];

async function generate(p) {
  const file = join(OUT_DIR, `${p.id}.jpg`);
  if (existsSync(file)) { console.log(`übersprungen (existiert): ${p.id}`); return; }

  const res = await fetch("https://fal.run/fal-ai/nano-banana", {
    method: "POST",
    // Datenschutz (01.11.2026): fal.ai speichert Ein-/Ausgaben sonst 90 Tage; Bild-Datei auf dem fal-CDN verfällt nach einer Stunde.
    headers: { Authorization: `Key ${KEY}`, "Content-Type": "application/json", "X-Fal-Store-IO": "0", "X-Fal-Object-Lifecycle-Preference": JSON.stringify({ expiration_duration_seconds: 3600 }) },
    body: JSON.stringify({
      prompt: `${p.prompt} ${BASE_STYLE}`,
      num_images: 1,
      output_format: "jpeg",
      aspect_ratio: "1:1",
    }),
  });
  if (!res.ok) throw new Error(`${p.id}: fal HTTP ${res.status} — ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const url = data?.images?.[0]?.url;
  if (!url) throw new Error(`${p.id}: keine Bild-URL in der Antwort`);
  const img = await fetch(url);
  writeFileSync(file, Buffer.from(await img.arrayBuffer()));
  console.log(`erzeugt: ${p.id}.jpg (${Math.round((await import("node:fs")).statSync(file).size / 1024)} kB)`);
}

for (const p of PERSONAS) {
  await generate(p);
}
console.log("fertig.");
