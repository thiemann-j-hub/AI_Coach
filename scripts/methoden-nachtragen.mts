/**
 * Methoden-Karte bei bestehenden Workspace-Szenarien nachtragen (04.12.2026).
 *
 *   node --conditions=react-server --import tsx scripts/methoden-nachtragen.mts                       # Trockenlauf: zeigt, wo die Karte fehlt, und die Vorschläge
 *   node --conditions=react-server --import tsx scripts/methoden-nachtragen.mts --schreiben           # trägt die Vorschläge ein
 *   … --karten <datei.json> --schreiben                                                               # trägt geprüfte Karten ein: { "<id>": { "name": "…", "schritte": ["…"] } }
 *   … --nur ws-a,ws-b                                                                                 # nur diese Szenarien
 *
 * Anlass: Seit dem 04.12.2026 schreibt der Builder die Methoden-Karte mit jedem Entwurf. Szenarien von davor haben
 * keine. Dieses Skript erzeugt NUR die Karte (kurzer Aufruf, `generateMethodenKarte`) und trägt sie ein. Alle anderen
 * Texte, der Status, die Stimme und das Spielbuch bleiben, wie sie sind (das Spielbuch hängt nicht an der Karte).
 * Private Szenarien (ws-mein-…) bleiben unberührt. Geschrieben wird nur, wenn das Dokument seit dem Lesen unverändert ist.
 *
 * Env (aus .env.local): COSMOS_ENDPOINT, COSMOS_KEY, COSMOS_DATABASE; für Vorschläge der Modellzugang wie im Betrieb.
 * Gibt keine Schlüssel aus.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

const here = dirname(fileURLToPath(import.meta.url));
config({ path: join(here, "..", ".env.local") });

const { runsContainer } = await import("../src/lib/cosmos");
const { generateMethodenKarte, gerichteteMethode } = await import("../src/ai/flows/scenario-generator");
const { validateScenario } = await import("../src/lib/simulation/scenario-schema");
type SimulationScenario = import("../src/lib/simulation/types").SimulationScenario;

const args = process.argv.slice(2);
const schreiben = args.includes("--schreiben");
const wert = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const nur = (wert("--nur") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const kartenDatei = wert("--karten");
const vorgaben: Record<string, unknown> = kartenDatei ? JSON.parse(readFileSync(kartenDatei, "utf8")) : {};

interface Doc {
  id: string;
  sessionId: string;
  docType: string;
  workspaceId?: string;
  status?: string;
  _etag?: string;
  scenario: SimulationScenario;
}

const container = runsContainer();
const { resources } = await container.items
  .query<Doc>({ query: "SELECT * FROM c WHERE c.docType = @dt", parameters: [{ name: "@dt", value: "sim_scenario" }] })
  .fetchAll();

const kandidaten = resources.filter((d) => d.scenario && !d.id.startsWith("ws-mein-") && (!nur.length || nur.includes(d.id)));
console.log(`Workspace-Szenarien: ${kandidaten.length}${nur.length ? " (Auswahl)" : ""} · ${schreiben ? "SCHREIBEN" : "Trockenlauf"}`);

let fehlt = 0;
let eingetragen = 0;
for (const d of kandidaten) {
  const s = d.scenario;
  if (s.candidateBriefing.methode) {
    console.log(`\n${d.id} (${d.status ?? "published"}): hat schon eine Karte: ${s.candidateBriefing.methode.name}`);
    continue;
  }
  fehlt++;
  const karte = d.id in vorgaben ? gerichteteMethode(vorgaben[d.id]) : await generateMethodenKarte(s);
  console.log(`\n${d.id} (${d.status ?? "published"}) · ${s.title}`);
  console.log(`  Ziele: ${s.candidateBriefing.goals.join(" | ")}`);
  console.log(`  Schlüsselmomente: ${s.assessment.checkpoints.map((c) => c.description).join(" | ")}`);
  if (!karte) {
    console.log("  KEINE KARTE (Vorschlag gescheitert oder Vorgabe ungültig)");
    continue;
  }
  console.log(`  ${d.id in vorgaben ? "Vorgabe" : "Vorschlag"}: ${karte.name}`);
  karte.schritte.forEach((x, i) => console.log(`    ${i + 1}. ${x}`));
  if (!schreiben) continue;
  // Nur die Karte kommt dazu; das gespeicherte Szenario wird sonst unverändert zurückgeschrieben (keine Neufassung
  // durch das Schema). Die Karte selbst hat `gerichteteMethode` schon auf die Grenzen des Schemas gebracht.
  const neu = { ...s, candidateBriefing: { ...s.candidateBriefing, methode: karte } };
  try {
    validateScenario(neu);
  } catch (e) {
    console.log(`  Hinweis: Das gespeicherte Szenario besteht das heutige Schema nicht (${e instanceof Error ? e.message.split("\n")[0].slice(0, 120) : e}); die Karte wird trotzdem eingetragen.`);
  }
  await container.items.upsert({ ...d, scenario: neu }, d._etag ? { accessCondition: { type: "IfMatch", condition: d._etag } } : undefined);
  eingetragen++;
  console.log("  → eingetragen");
}
console.log(`\nOhne Karte: ${fehlt} · eingetragen: ${eingetragen}`);
process.exit(0);
