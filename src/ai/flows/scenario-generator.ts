import { anredeBlock } from '@/lib/anrede';
/**
 * B3b (Welle B, Synthesia-Vergleich §7) — Concierge-Generator:
 * Freitext-Brief + optionales Kunden-Dokument → vollständiger Szenario-Entwurf
 * nach dem 13-Felder-DNA-Schema. Der Entwurf ist IMMER nur ein Entwurf:
 * das harte Zod-Schema (scenario-schema.ts) gate-t maschinell, der Betreiber
 * reviewt inhaltlich, erst dann erreicht ein Szenario per upsert-scenario.ts
 * die Workspace-Partition. (Welle C hängt später ein Self-Service-UI vor
 * genau diesen Flow.)
 *
 * Qualitätsmuster: die besten Bestands-Szenarien dienen als Stil-Vorlagen im
 * Meta-Prompt (Sparring-Beschluss 18.08.); bei Schema-Fehlern bekommt das
 * Modell EINEN zweiten Versuch mit der konkreten Fehlerliste.
 *
 * Paket 5, S15/C39 (12.11.2026): Der Entwurf entsteht in der Sprache des Auftrags und trägt immer mindestens drei
 * echte Einwände der Rolle. Nach dem Schema prüfen einfache Regeln Sprache, Einwände und Gesprächsdauer; ein Verstoß
 * zählt wie ein Schema-Fehler (ein zweiter Versuch mit dem Befund, sonst Fehler). Id und Sprache setzt der Code, nie
 * die Modellantwort.
 */

import { ai } from '@/ai/genkit';
import { sanitizeForPrompt } from '@/lib/prompt-guard';
import { getScenario } from '@/lib/simulation/scenarios';
import { validateScenario } from '@/lib/simulation/scenario-schema';
import { ergaenzeAnker, faehigkeitenKatalog } from '@/lib/simulation/faehigkeiten';
import { PERSONA_VOICES, type SimulationScenario } from '@/lib/simulation/types';

/** Stil-Vorlagen: je eine starke Mitarbeiter- und eine Verhandlungs-DNA. */
const TEMPLATE_IDS = ['sim-coaching-morgan', 'sim-peer-falk'] as const;

export interface ScenarioDraftArgs {
  /** Freitext-Brief des Betreibers/Kunden: Situation, Zielgruppe, Lernziel. */
  brief: string;
  /** Ziel-Id (ws-…); der Generator übernimmt sie unverändert. */
  id: string;
  /** Optionales Kunden-Material (Produktinfos, Einwände, Preislisten …). */
  sourceDocument?: string;
  category?: 'mitarbeiterfuehrung' | 'zusammenarbeit' | 'vertrieb' | 'stakeholder';
  difficulty?: 1 | 2 | 3;
  /** Gewünschte Sprache. Sie gilt nur, wenn die Sprache des Auftrags nicht eindeutig ist (siehe `zielSprache`). */
  locale?: 'de' | 'en';
  /**
   * Welle C (Überarbeitungs-Runde, Synthesia-Muster »describe any changes«):
   * der bisherige Entwurf + der Änderungswunsch des Kunden-Admins. Der
   * Generator überarbeitet den Entwurf, statt neu zu würfeln.
   */
  previousDraft?: SimulationScenario;
  reviseNote?: string;
  /**
   * Welle 4: privates Szenario aus den drei Sätzen einer lernenden Person („Mein echtes Gespräch vorbereiten“).
   * Der Generator anonymisiert: keine Namen echter Personen oder Firmen, Rollenbezeichnungen statt Namen,
   * ein erfundener Name für die Spielfigur; die vom Menschen genannten Fakten bleiben.
   */
  privat?: boolean;
  /**
   * Eigener Fall nach dem Muster eines Katalog-Rollenspiels (04.12.2026, Nordskills-Auswertung Schritt 2):
   * Gesprächsart, Methode und Haltung der Rolle kommen aus dem Muster, der Fall aus dem Auftrag. Namen, Firmen,
   * Produkte und Zahlen des Musters werden nicht übernommen.
   */
  vorlage?: SimulationScenario;
  /** Angebot der lernenden Person (Vertrieb): ihre Unterlagen. Die Rolle kennt davon nur, was im Gespräch gesagt wird. */
  angebot?: string;
}

const DE_WOERTER = new Set('der die das und ist nicht ein eine einen einem mit für auf ich sie er wir den dem des zu im von dass sich auch wird hat sind bei oder aber wenn wie noch nach über mein meine kann soll seit weil sehr nur'.split(' '));
const EN_WOERTER = new Set('the and is are of to with for you your not that this has have but when how my our their she he they who can should from at as be by does about'.split(' '));

/**
 * PURE (getestet): Sprache eines Textes grob bestimmen, über häufige Wörter und Umlaute. null = kein klares Urteil
 * (zu wenig Text oder gemischt). Reicht für die Frage „deutsch oder englisch“, mehr kann ein Szenario nicht sein.
 */
export function textSprache(text: string): 'de' | 'en' | null {
  let de = 0;
  let en = 0;
  for (const w of text.toLowerCase().split(/[^a-zäöüß]+/)) {
    if (DE_WOERTER.has(w) || /[äöüß]/.test(w)) de++;
    else if (EN_WOERTER.has(w)) en++;
  }
  if (Math.max(de, en) < 3) return null;
  if (de >= 2 * en) return 'de';
  return en >= 2 * de ? 'en' : null;
}

/**
 * PURE (getestet): In welcher Sprache der Entwurf entsteht. Überarbeitung: die Sprache des bisherigen Entwurfs.
 * Sonst die Sprache des Auftrags (deutscher Auftrag → deutsches Szenario); ist sie nicht eindeutig, die gewünschte
 * Sprache, sonst Deutsch.
 */
export function zielSprache(args: Pick<ScenarioDraftArgs, 'brief' | 'locale' | 'previousDraft'>): 'de' | 'en' {
  if (args.previousDraft) return args.previousDraft.locale;
  return textSprache(args.brief) ?? args.locale ?? 'de';
}

/** Verlangt der Änderungswunsch selbst eine andere Gesprächsdauer? */
const WUNSCH_NENNT_DAUER = /\bmin(ute[ns]?)?\b|dauer|duration|länger|kürzer|longer|shorter/i;

/**
 * PURE (getestet): Gesprächsdauer, die der Entwurf bekommen soll. `max` = „nicht länger als gewünscht“; null heißt,
 * der Änderungswunsch nennt selbst eine Dauer, dann gilt nur der Rahmen des Schemas (5 bis 60 Minuten).
 */
export function wunschDauer(args: Pick<ScenarioDraftArgs, 'privat' | 'previousDraft' | 'reviseNote'>): { dauer: number; pruefung: number; max: number | null } {
  const alt = args.previousDraft;
  if (alt) {
    const frei = WUNSCH_NENNT_DAUER.test(args.reviseNote ?? '');
    return { dauer: alt.durationMin, pruefung: alt.checkDurationMin ?? alt.durationMin, max: frei ? null : alt.durationMin };
  }
  return args.privat ? { dauer: 10, pruefung: 8, max: 10 } : { dauer: 15, pruefung: 10, max: 15 };
}

/** Ein Einwand, der die Rolle von außen beschreibt („Sie wendet ein, dass …“), statt sie sprechen zu lassen. */
const EINWAND_VON_AUSSEN = /^(er|sie|die rolle|die persona|he|she|the persona)\s+(wendet|argumentiert|entgegnet|verweist|weist|betont|sagt|meint|objects|argues|points|pushes|says)\b/i;

/**
 * PURE (getestet): einfache Regeln über das Schema hinaus (Paket 5, S15). Gibt die Verstöße als lesbare Liste zurück;
 * sie geht beim zweiten Versuch als Befund an das Modell.
 */
export function regelVerstoesse(
  draft: SimulationScenario,
  soll: { locale: 'de' | 'en'; maxDauerMin: number | null }
): string[] {
  const v: string[] = [];
  const b = draft.candidateBriefing;
  const d = draft.personaDna;
  const sprache = soll.locale === 'en' ? 'Englisch' : 'Deutsch';
  const gruppen: Array<[string, string[]]> = [
    ['title/teaser', [draft.title, draft.teaser]],
    ['persona.role/personaDna.background', [draft.persona.role, d.background, d.selfImage]],
    ['candidateBriefing (yourRole, relationship, incidents)', [b.yourRole, b.relationship, ...b.incidents]],
    ['candidateBriefing.goals', b.goals],
    ['personaDna.objectionPlaybook/openingLine', [...d.objectionPlaybook.flatMap((o) => [o.trigger, o.objection]), d.openingLine]],
  ];
  for (const [feld, texte] of gruppen) {
    const ist = textSprache(texte.join(' '));
    if (ist && ist !== soll.locale) v.push(`${feld}: muss auf ${sprache} geschrieben sein`);
  }
  if (d.objectionPlaybook.length < 3) {
    v.push(`personaDna.objectionPlaybook: mindestens 3 Einwände der Rolle, es sind ${d.objectionPlaybook.length}`);
  }
  d.objectionPlaybook.forEach((o, i) => {
    if (EINWAND_VON_AUSSEN.test(o.objection.trim()) || o.objection.includes(d.name)) {
      v.push(`personaDna.objectionPlaybook.${i}.objection: schreibe den Einwand als wörtliche Rede der Rolle (Ich-Form), nicht als Beschreibung von außen`);
    }
  });
  if (soll.maxDauerMin !== null && draft.durationMin > soll.maxDauerMin) {
    v.push(`durationMin: ${draft.durationMin} ist länger als gewünscht (höchstens ${soll.maxDauerMin})`);
  }
  if (draft.checkDurationMin !== undefined && draft.checkDurationMin > draft.durationMin) {
    v.push(`checkDurationMin: ${draft.checkDurationMin} darf nicht länger sein als durationMin (${draft.durationMin})`);
  }
  return v;
}

/**
 * Regeln der Methoden-Karte (04.12.2026). Sie stehen im Auftrag für das ganze Szenario (Regel 15) und im Auftrag für die
 * Karte allein (`buildMethodenKartePrompt`).
 */
export const METHODEN_REGELN: readonly string[] = [
  'name: höchstens 40 Zeichen und fünf Wörter. Er benennt das VORGEHEN, nicht Thema oder Anlass: eine einprägsame Formel aus den Stichworten der Schritte (»Anerkennung, Lücke, Weg«, »Bedarf, Verantwortung, Zusage«) oder ein Gegensatz (»Paket statt Prozent«, »Ich-Botschaft statt Vorwurf«). NICHT »Umgang mit …«, »…gespräch« oder »…verhandlung«, kein Markenname, kein Kürzel.',
  'schritte: 3–4 Schritte, je höchstens 90 Zeichen, ohne Nummer davor, in der Reihenfolge, in der das Gespräch gelingt. Form: Stichwort plus Kern (»Frage: offen fragen, Stille aushalten, ein zweites Mal fragen«). ÜBERTRAGBAR auf andere Gespräche: ohne Namen, Zahlen, Rollenbezeichnungen (»die Kundin«) oder Einzelheiten dieses Falls; schreibe »der andere« oder »das Gegenüber«. Die Anwendung auf den Fall steht in approachHints.',
  'Wer genau nach den Schritten vorgeht, muss die drei Ziele, die checkpoints und die concessionConditions erfüllen können: gleiche Reihenfolge, gleiche Zählregeln (verlangt ein checkpoint zweimaliges Nachfragen, steht das im Schritt).',
  'Die Karte verrät nichts aus hiddenDrivers. Der Methodenname steht NUR in der Karte: nicht in goals, approachHints oder checkpoints.',
];

/** PURE (getestet): baut den Meta-Prompt des Generators. */
export function buildScenarioGeneratorPrompt(args: ScenarioDraftArgs & {
  /** Fehlerliste des vorigen Versuchs (Retry) — leer beim ersten Lauf. */
  previousIssues?: string;
}): string {
  // 12.11.2026: Die Vorlagen gehen ohne `competencyFocus` in den Prompt. Das Feld hat keinen Leser mehr, und das
  // Modell füllte es mit Ids aus der Fähigkeiten-Bibliothek: Der Entwurf scheiterte am Schema, der zweite Versuch
  // sprengte die Frist (live gemessen: zweimal rund 55 Sekunden).
  const templates = TEMPLATE_IDS.map((id) => getScenario(id))
    .filter((s): s is SimulationScenario => Boolean(s))
    .map((s) => ({ ...s, competencyFocus: undefined }));
  const locale = zielSprache(args);
  const sprache = locale === 'en' ? 'Englisch' : 'Deutsch';
  const zeit = wunschDauer(args);
  // Überarbeitung: Kategorie und Stufe des bisherigen Entwurfs gelten weiter (vorher fiel der Prompt auf die Standardwerte zurück).
  const category = args.category ?? args.previousDraft?.category ?? 'mitarbeiterfuehrung';
  const difficulty = args.difficulty ?? args.previousDraft?.difficulty ?? 2;
  const brief = sanitizeForPrompt(args.brief.slice(0, 4000), { label: 'BRIEF' }).sanitized;
  const doc = args.sourceDocument
    ? sanitizeForPrompt(args.sourceDocument.slice(0, 20_000), { label: 'MATERIAL' }).sanitized
    : '';

  return `Du bist Szenario-Autor:in für eine Gesprächssimulation (Führungskräfte- und Vertriebstraining).
Erstelle aus dem BRIEF (und ggf. MATERIAL) EIN vollständiges Szenario als JSON nach dem Schema der VORLAGEN.

AUTORENREGELN (hart, werden maschinell geprüft):
1. id ist exakt "${args.id}" (nicht ändern).
2. personaDna.background ist der STABILE Charakterbogen — die konkrete Situation gehört NICHT hinein (keine Formulierungen wie "gerade eben", "heute Morgen", "in diesem Gespräch").
3. Die Situation lebt in candidateBriefing (yourRole, relationship, incidents) und im objectionPlaybook.
4. objectionPlaybook: 3–6 Einträge, JEDER mit trigger (wann) und objection: ein echter Einwand der Rolle in IHREN Worten (wörtliche Rede in Ich-Form, so wie sie ihn im Gespräch sagt). Schreibe den Einwand, NIE die erwartete Antwort des Übenden und keine Beschreibung von außen (»sie wendet ein, dass …«).
5. candidateBriefing.goals: GENAU 3 Ziele — Beziehungsziel, Strukturziel, EIN konkretes inhaltliches Anliegen.
6. assessment.competencies: 3–5 Anker. BEVORZUGT Fähigkeiten aus der BIBLIOTHEK (unten): dann ist key exakt die Bibliotheks-Id, label der Titel, rubric leer (wird ergänzt) — gleiche Fähigkeit, gleiche Messlatte über alle Szenarien. Nur wenn keine passt: eigener key, label als BEOBACHTBARES Verhalten (nicht "zeigt Empathie", sondern "erkennt die Perspektive an, bevor …") und rubric (Anweisung an den Bewerter: woran erkennt man Stufe 1 bis 4?). Jeder Anker mit weight (relativ, z. B. 15–30).
12. personaDna.freigabeRegel: die Obergrenze der Verschlossenheit in 2–3 Sätzen („nie von selbst … spätestens nach …“), damit das Gespräch gewinnbar ist. personaDna.endbedingungen: 2–4 Momente, in denen die Rolle das Gespräch selbst beendet (Ziel erreicht, Gegenüber verabschiedet sich, Abbruch nach Eskalations-Trigger).
7. assessment.checkpoints: 3–6 prüfbare Schlüsselmomente mit ids im Muster "${args.id.replace(/^ws-/, '')}-…" (eindeutig).
8. personaDna vollständig: hiddenDrivers (nie aussprechen), positions (sagt sie offen) GETRENNT von interests (gibt sie erst bei ehrlichem Erkunden preis), concessionConditions (wann wird sie kooperativer — JEDE Bedingung verlangt BEOBACHTBARES VERHALTEN des Übenden: nachfragen, spiegeln, konkret vereinbaren, belegen; nie nur „überzeugend argumentiert“ oder „Nutzen erklärt“), escalationTriggers, knowledgeBounds (was sie NICHT weiß), facts (exakte Zahlen/Namen — NUR aus BRIEF/MATERIAL, nie erfunden), openingLine.
9. SPRACHE: Schreibe ALLE Inhalte auf ${sprache}, auch wenn VORLAGEN oder MATERIAL in einer anderen Sprache vorliegen: Titel, Teaser, Rollenbezeichnung, Briefing, Ziele, Einwände, Eröffnungssatz. locale "${locale}"; category "${category}"; difficulty ${difficulty}; durationMin ${zeit.dauer}${zeit.max === null ? ' (oder die Dauer aus dem ÄNDERUNGSWUNSCH)' : ' (nie länger)'}, checkDurationMin ${zeit.pruefung} (nie länger als durationMin); timeboxMin ${zeit.dauer}.
10. persona.name === personaDna.name. Erfinde realistische, aber fiktive Namen — übernimm KEINE echten Personennamen aus dem MATERIAL. persona.voice: genau einer von ${PERSONA_VOICES.map((v) => `"${v}"`).join(', ')}, sonst das Feld weglassen.
11. Titel-Konvention: "Motto — Gesprächstyp mit <Name>".
13. persona.firma: ${args.privat ? 'weglassen (privates Szenario, keine Firmennamen).' : 'die Firma, bei der die ROLLE arbeitet (höchstens 80 Zeichen), NUR wenn BRIEF oder MATERIAL sie nennen; sonst das Feld weglassen. Erfinde keine Firma und übernimm keine aus den VORLAGEN.'}${args.privat ? `
14. PRIVATES SZENARIO (die Person bereitet ihr echtes Gespräch vor): Übernimm KEINE Namen echter Personen oder Firmen aus dem BRIEF — ersetze sie durch Rollenbezeichnungen (»mein Projektleiter«, »die Kundin«, »das Unternehmen«) und gib der Spielfigur einen erfundenen, zur Rolle passenden Namen. Die vom Menschen beschriebenen Verhaltensweisen, Zahlen und Anlässe bleiben erhalten; erfinde nur, was für eine spielbare Rolle fehlt (Hintergrund, verdeckte Motive, Einwände, Freigabe-Regel, Endbedingungen). candidateBriefing in der Du-Form aus Sicht der Person.` : ''}
15. candidateBriefing.methode: IMMER angeben. Die EINE Methode, die dieses Gespräch übt, als Karte mit name und schritte.
${METHODEN_REGELN.map((r) => `   - ${r}`).join('\n')}${musterRegeln(args)}

BIBLIOTHEK DER FÄHIGKEITEN (Id in Klammern der Titel):
${faehigkeitenKatalog(locale)}

VORLAGEN (Stil, Tiefe und Feldnutzung — NICHT den Inhalt kopieren):
${templates.map((t) => JSON.stringify(t)).join('\n---\n')}
${musterBlock(args.vorlage)}
BRIEF
${brief}
${args.angebot?.trim() ? `\nMEIN ANGEBOT (Unterlagen der lernenden Person)\n${sanitizeForPrompt(args.angebot.trim().slice(0, 800), { label: 'ANGEBOT' }).sanitized}\n` : ''}${doc ? `\nMATERIAL (Kundenunterlagen — Fakten hieraus verwenden)\n${doc}` : ''}
${args.previousDraft ? `\nBISHERIGER ENTWURF (überarbeite IHN — behalte Bewährtes, ändere nur, was der ÄNDERUNGSWUNSCH verlangt):\n${JSON.stringify(args.previousDraft)}` : ''}
${args.reviseNote ? `\nÄNDERUNGSWUNSCH DES AUTORS:\n${sanitizeForPrompt(args.reviseNote.slice(0, 2000), { label: 'WUNSCH' }).sanitized}` : ''}
${args.previousIssues ? `\nDEIN VORIGER ENTWURF SCHEITERTE AN DIESEN FEHLERN — behebe genau sie:\n${args.previousIssues}` : ''}

Gib AUSSCHLIESSLICH das JSON-Objekt des Szenarios zurück (kein Markdown, keine Erklärungen).`;
}

/**
 * PURE (getestet): Zusatzregeln für „eigener Fall nach dem Muster eines Katalog-Rollenspiels“ und für das eigene
 * Angebot. Ohne Muster und ohne Angebot leer (der Prompt bleibt, wie er war).
 */
export function musterRegeln(args: Pick<ScenarioDraftArgs, 'vorlage' | 'angebot'>): string {
  const z: string[] = [];
  const v = args.vorlage;
  if (v) {
    z.push(
      `16. MUSTER: Die Person übt ihren EIGENEN Fall nach dem MUSTER (unten). Übernimm aus dem MUSTER nur drei Dinge: die Gesprächsart (conversationType "${v.conversationType}"), die Methode WÖRTLICH (candidateBriefing.methode: Name und Schritte unverändert) und die Haltung der Rolle. Baue die Schlüsselmomente (assessment.checkpoints) entlang der Schritte dieser Methode, jeden am eigenen Fall. Übernimm KEINE Namen, Firmen, Produkte, Zahlen oder Vorfälle aus dem MUSTER; der Fall kommt allein aus dem BRIEF.`
    );
  }
  if (args.angebot?.trim()) {
    z.push(
      `${v ? 17 : 16}. ANGEBOT: Die Angaben unter MEIN ANGEBOT sind die Unterlagen der lernenden Person. Schreibe sie als Zeilen in candidateBriefing.factSheet, jede Zahl wörtlich, nichts dazuerfinden. Die Rolle kennt das Angebot NUR aus dem, was im Gespräch gesagt wird (so in personaDna.knowledgeBounds festhalten): Sie beurteilt es aus dem Gesagten und hakt nach, wenn etwas zu billig oder widersprüchlich klingt (dafür ein Eintrag im objectionPlaybook).`
    );
  }
  return z.length ? `\n${z.join('\n')}` : '';
}

/**
 * PURE (getestet): Eigenes Angebot (04.12.2026). Die Rolle beurteilt ein Angebot nur aus dem, was sie gehört hat oder
 * schriftlich vor sich hat, und hakt nach, wenn etwas zu billig oder widersprüchlich klingt. Das Modell schrieb das
 * im Probelauf nicht verlässlich selbst; darum steht es fest in Wissensgrenzen und Einwänden (innerhalb der Grenzen
 * des Schemas: höchstens 8 Wissensgrenzen, höchstens 6 Einwände).
 */
export function mitAngebotsRegel(dna: SimulationScenario['personaDna'], locale: 'de' | 'en'): SimulationScenario['personaDna'] {
  const en = locale === 'en';
  const grenze = en
    ? 'Knows the offer only from what was said in the conversation or lies in front of her or him in writing; does not know internal limits or margins of the other side.'
    : 'Kennt das Angebot nur aus dem, was im Gespräch gesagt wurde oder schriftlich vorliegt; interne Spielräume und Grenzen der Gegenseite kennt die Rolle nicht.';
  const einwand = en
    ? { trigger: 'A number or promise sounds too cheap, or contradicts what was said or offered before', objection: 'Hold on, that does not fit what I heard a moment ago. How does that number come about?' }
    : { trigger: 'Eine Zahl oder Zusage klingt zu billig oder widerspricht dem, was vorher gesagt oder angeboten wurde', objection: 'Moment, das passt nicht zu dem, was ich eben gehört habe. Wie kommt diese Zahl zustande?' };
  return {
    ...dna,
    knowledgeBounds: dna.knowledgeBounds.length < 8 ? [...dna.knowledgeBounds, grenze] : dna.knowledgeBounds,
    objectionPlaybook: dna.objectionPlaybook.length < 6 ? [...dna.objectionPlaybook, einwand] : dna.objectionPlaybook,
  };
}

/**
 * PURE (getestet): das Muster für den Prompt, nur Gesprächsart, Methode und Haltung der Rolle. Von der Haltung geht
 * nur der Ton und der erste Satz des Auftretens mit: Die weiteren Sätze tragen Einzelheiten des Katalog-Falls.
 */
export function musterBlock(v: SimulationScenario | undefined): string {
  if (!v) return '';
  const m = v.candidateBriefing.methode;
  const methode = m ? `Methode: ${m.name}\n${m.schritte.map((s, i) => `  ${i + 1}. ${s}`).join('\n')}\n` : '';
  return `\nMUSTER (nur Gesprächsart, Methode und Haltung übernehmen; keine Namen, Firmen, Produkte, Zahlen)\nGesprächsart: ${v.conversationType}\n${methode}Haltung der Rolle: ${v.personaDna.personality.tone} ${v.personaDna.publicBehavior[0] ?? ''}\n`;
}

/** Welle C: stabile ws--Id aus einem Brief ableiten (Slug + Zufallssuffix). */
export function draftIdFromBrief(brief: string, random: string): string {
  const slug = brief
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .filter(Boolean)
    .slice(0, 4)
    .join('-')
    .slice(0, 40);
  return `ws-${slug || 'szenario'}-${random}`;
}

/** Entfernt ggf. Markdown-Zäune und parst das JSON des Modells. */
export function parseDraftJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

/** Stichwort eines Schritts in der Form „Stichwort: Kern“, sonst null. */
function stichwort(schritt: string): string | null {
  const i = schritt.indexOf(':');
  if (i < 2 || i > 30) return null;
  const wort = schritt.slice(0, i).trim();
  return /^\p{L}[\p{L} -]*$/u.test(wort) ? wort : null;
}

/**
 * PURE (getestet): Ein Name in Formel-Form („A, B, C“) besteht aus den Stichworten der Schritte. Live gesehen am
 * 04.12.2026: Name „Klarheit, Empathie, Verbindlichkeit“, die Schritte trugen andere Stichworte. Passt ein Teil des
 * Namens zu keinem Stichwort (Vergleich über die ersten fünf Buchstaben), wird der Name aus den Stichworten gebaut.
 * Namen in anderer Form („Paket statt Prozent“) und Karten ohne Stichworte bleiben, wie sie sind.
 */
export function formelName(name: string, schritte: string[]): string {
  if (!name.includes(',') || /\b(statt|instead)\b/i.test(name)) return name;
  const worte = schritte.map(stichwort);
  if (worte.some((w) => w === null)) return name;
  const stamm = (x: string) => x.toLowerCase().replace(/[^\p{L}]/gu, '').slice(0, 5);
  const staemme = (worte as string[]).map(stamm);
  const teile = name.split(',').map((t) => t.trim()).filter(Boolean);
  if (teile.every((t) => staemme.includes(stamm(t)))) return name;
  const neu = (worte as string[]).join(', ');
  return neu.length <= 60 ? neu : name;
}

/**
 * PURE (getestet): Methoden-Karte der Modellantwort richten oder verwerfen (04.12.2026). Die Karte ist freiwillig:
 * Eine verunglückte Karte fällt weg (undefined), statt den ganzen Entwurf am Schema scheitern zu lassen, denn ein
 * zweiter Versuch kostet rund 50 Sekunden. Nummern vor den Schritten fallen weg (die Anzeige nummeriert selbst),
 * mehr als fünf Schritte werden gekürzt.
 */
export function gerichteteMethode(raw: unknown): { name: string; schritte: string[] } | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const m = raw as Record<string, unknown>;
  const name = typeof m.name === 'string' ? m.name.trim() : '';
  const schritte = (Array.isArray(m.schritte) ? m.schritte : [])
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim().replace(/^\d+[.)]\s*/, ''))
    .filter((x) => x.length > 0 && x.length <= 160)
    .slice(0, 5);
  if (!name || name.length > 80 || schritte.length < 2) return undefined;
  return { name: formelName(name, schritte), schritte };
}

/**
 * PURE (getestet): Kleinigkeiten der Modellantwort richten, bevor das Schema prüft (12.11.2026). Live gemessen
 * scheiterte etwa jeder zweite erste Versuch an solchen Stellen, und ein zweiter Versuch kostet weitere 50 Sekunden.
 *  - `competencyFocus` liest niemand mehr: weg damit.
 *  - `persona.voice` mit erfundenem Namen: weg damit (die Stimme wählt der Admin im Builder).
 *  - Einwände ohne `trigger` oder `objection` fallen weg, solange drei vollständige bleiben.
 *  - Methoden-Karte (04.12.2026): gerichtet oder verworfen, siehe `gerichteteMethode`.
 * Alles andere bleibt, wie es ist, und geht ungeschönt in die Schema-Prüfung.
 */
export function richteKleinigkeiten(raw: unknown): unknown {
  const istObjekt = (x: unknown): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
  if (!istObjekt(raw)) return raw;
  const out: Record<string, unknown> = { ...raw, competencyFocus: undefined };
  if (istObjekt(out.persona) && !(PERSONA_VOICES as readonly unknown[]).includes(out.persona.voice)) {
    out.persona = { ...out.persona, voice: undefined };
  }
  if (istObjekt(out.personaDna) && Array.isArray(out.personaDna.objectionPlaybook)) {
    const text = (x: unknown) => typeof x === 'string' && x.trim().length > 0;
    const ganz = out.personaDna.objectionPlaybook.filter((o) => istObjekt(o) && text(o.trigger) && text(o.objection));
    if (ganz.length >= 3) out.personaDna = { ...out.personaDna, objectionPlaybook: ganz };
  }
  if (istObjekt(out.candidateBriefing) && 'methode' in out.candidateBriefing) {
    const { methode: roh, ...briefing } = out.candidateBriefing;
    const methode = gerichteteMethode(roh);
    out.candidateBriefing = methode ? { ...briefing, methode } : briefing;
  }
  return out;
}

/**
 * PURE (getestet): macht aus der Modellantwort den fertigen Entwurf oder wirft mit lesbarer Fehlerliste.
 * Paket 5, C39: Id und Sprache kommen vom Auftrag, nie aus der Modellantwort (vorher konnte das Modell die Id ändern,
 * und der Entwurf landete unter einer fremden Id). Danach Schema, dann die einfachen Regeln (`regelVerstoesse`).
 */
export function fertigerEntwurf(raw: unknown, args: ScenarioDraftArgs): SimulationScenario {
  const locale = zielSprache(args);
  const gerichtet = richteKleinigkeiten(raw);
  const fest =
    gerichtet && typeof gerichtet === 'object' && !Array.isArray(gerichtet) ? { ...gerichtet, id: args.id, locale } : gerichtet;
  const geprueft = validateScenario(fest);
  // Methoden-Karte in der falschen Sprache: weg damit, kein zweiter Versuch (die Karte ist freiwillig).
  const karte = geprueft.candidateBriefing.methode;
  const karteSprache = karte ? textSprache([karte.name, ...karte.schritte].join(' ')) : null;
  const { methode: _karte, ...ohneKarte } = geprueft.candidateBriefing;
  void _karte;
  const draft = karteSprache && karteSprache !== locale ? { ...geprueft, candidateBriefing: ohneKarte } : geprueft;
  const verstoesse = regelVerstoesse(draft, { locale, maxDauerMin: wunschDauer(args).max });
  if (verstoesse.length) {
    throw new Error(`Entwurf verletzt die Autorenregeln:\n${verstoesse.map((x) => `- ${x}`).join('\n')}`);
  }
  // Firma der Rolle (Paket 5, S19): nur, wenn Auftrag, Material oder der bisherige Entwurf sie nennen. Sonst bleibt
  // das Feld leer, damit keine erfundene oder aus den Vorlagen übernommene Firma im Rollen-Prompt landet.
  const { firma: genannt, ...persona } = draft.persona;
  const firma = genannt?.trim();
  const quelle = [args.brief, args.sourceDocument, args.reviseNote, args.previousDraft?.persona.firma].join('\n').toLowerCase();
  const behalten = firma && !args.privat && quelle.includes(firma.toLowerCase()) ? firma : null;
  // Muster (04.12.2026): Gesprächsart und Methode gelten wörtlich aus dem Katalog-Rollenspiel. Die Methode nur bei
  // gleicher Sprache; sonst bleibt die Karte, die der Entwurf in seiner Sprache mitbringt.
  const muster = args.vorlage;
  const musterKarte = muster && muster.locale === locale ? muster.candidateBriefing.methode : undefined;
  return {
    ...draft,
    ...(muster ? { conversationType: muster.conversationType } : {}),
    ...(musterKarte ? { candidateBriefing: { ...draft.candidateBriefing, methode: musterKarte } } : {}),
    ...(args.angebot?.trim() ? { personaDna: mitAngebotsRegel(draft.personaDna, locale) } : {}),
    persona: behalten ? { ...persona, firma: behalten } : persona,
    // Welle 1: Bibliotheks-Anker bekommen Titel und Vier-Stufen-Rubrik aus der Bibliothek.
    assessment: { ...draft.assessment, competencies: ergaenzeAnker(draft.assessment.competencies, draft.locale) },
  };
}

/** PURE (getestet): Auftrag, NUR die Methoden-Karte zu einem fertigen Szenario zu schreiben. */
export function buildMethodenKartePrompt(s: SimulationScenario): string {
  const b = s.candidateBriefing;
  const liste = (x: string[]) => x.map((t, i) => `${i + 1}. ${t}`).join('\n');
  return `Du schreibst die Methoden-Karte zu einem fertigen Szenario einer Gesprächssimulation. Sie steht im Briefing über den Hinweisen und nennt die EINE Methode, die dieses Gespräch übt.

REGELN
${METHODEN_REGELN.map((r) => `- ${r}`).join('\n')}
- SPRACHE: ${s.locale === 'en' ? 'Englisch' : 'Deutsch'}.

SZENARIO
Titel: ${s.title}
Gesprächsart: ${s.conversationType}
goals:
${liste(b.goals)}
approachHints:
${liste(b.approachHints ?? [])}
checkpoints:
${liste(s.assessment.checkpoints.map((c) => c.description))}
concessionConditions:
${liste(s.personaDna.concessionConditions)}

Gib AUSSCHLIESSLICH dieses JSON zurück (kein Markdown, keine Erklärung): {"name":"…","schritte":["…","…","…"]}`;
}

/**
 * Erzeugt nur die Methoden-Karte (04.12.2026): für Entwürfe, deren Karte fehlt oder verworfen wurde, und zum Nachtragen
 * bei bestehenden Szenarien (`scripts/methoden-nachtragen.mts`). Ein kurzer Aufruf; scheitert er, gibt es keine Karte
 * (null) und nie einen Fehler: Die Karte ist freiwillig.
 */
export async function generateMethodenKarte(s: SimulationScenario): Promise<{ name: string; schritte: string[] } | null> {
  try {
    const response = await ai.generate({
      prompt: buildMethodenKartePrompt(s),
      config: { maxOutputTokens: 1024, temperature: 0.4, thinkingConfig: { thinkingBudget: 0 } },
    });
    const karte = gerichteteMethode(parseDraftJson(response.text ?? ''));
    if (!karte) return null;
    const sprache = textSprache([karte.name, ...karte.schritte].join(' '));
    return sprache && sprache !== s.locale ? null : karte;
  } catch {
    return null;
  }
}

/** PURE (getestet): Auftrag, NUR die Endbedingungen der Rolle zu einem fertigen Szenario zu schreiben. */
export function buildEndbedingungenPrompt(s: SimulationScenario): string {
  const liste = (x: string[]) => x.map((t, i) => `${i + 1}. ${t}`).join('\n');
  const d = s.personaDna;
  return `Du schreibst die ENDBEDINGUNGEN der Rolle ${d.name} zu einem fertigen Szenario einer Gesprächssimulation: die Momente, in denen die Rolle das Gespräch selbst beendet.

REGELN
- Genau 3 Endbedingungen, jede ein Satz aus Sicht der Rolle (Anrede »du« an die Rolle), höchstens 250 Zeichen.
- Die erste: Das Ziel ist erreicht. Nenne ALLE Bestandteile, die dafür vereinbart sein müssen (aus dem inhaltlichen Ziel und den Schlüsselmomenten), und dass du zugestimmt hast.
- Die zweite: Dein Gegenüber verabschiedet sich oder vertagt das Gespräch.
- Die dritte: Abbruch nach einem Eskalations-Trigger, konkret für diesen Fall.
- SPRACHE: ${s.locale === 'en' ? 'Englisch' : 'Deutsch'}.

SZENARIO
Titel: ${s.title}
Ziele der lernenden Person:
${liste(s.candidateBriefing.goals)}
Schlüsselmomente:
${liste(s.assessment.checkpoints.map((c) => c.description))}
Wann die Rolle kooperativer wird:
${liste(d.concessionConditions)}
Eskalations-Trigger:
${liste(d.escalationTriggers)}

Gib AUSSCHLIESSLICH ein JSON-Array mit 3 Texten zurück (kein Markdown, keine Erklärungen).`;
}

/** PURE (getestet): Antwort des Modells auf zulässige Endbedingungen bringen (2 bis 4 Texte, je höchstens 300 Zeichen); sonst null. */
export function gerichteteEndbedingungen(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const texte = raw.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter((x) => x.length >= 10 && x.length <= 300);
  return texte.length >= 2 ? texte.slice(0, 4) : null;
}

/**
 * 04.12.2026: Fehlen einem Entwurf die Endbedingungen (im Probelauf einer von drei), holt ein kurzer Aufruf nur sie
 * nach. Ohne Endbedingungen beendet die Rolle das Gespräch nie selbst, und „bestanden durch Ziel“ ist nicht möglich.
 * Scheitert der Aufruf, bleibt der Entwurf ohne sie (null, nie ein Fehler).
 */
export async function generateEndbedingungen(s: SimulationScenario): Promise<string[] | null> {
  try {
    const response = await ai.generate({
      prompt: buildEndbedingungenPrompt(s),
      config: { maxOutputTokens: 1024, temperature: 0.3, thinkingConfig: { thinkingBudget: 0 } },
    });
    const texte = gerichteteEndbedingungen(parseDraftJson(response.text ?? ''));
    if (!texte) return null;
    const sprache = textSprache(texte.join(' '));
    return sprache && sprache !== s.locale ? null : texte;
  } catch {
    return null;
  }
}

/**
 * Erzeugt einen validierten Entwurf; bei Schema-Fehlern oder Regelverstößen EIN
 * Retry mit konkreter Fehlerliste. Wirft, wenn auch der zweite Versuch scheitert —
 * lieber ein ehrlicher Fehler als ein stiller Schrott-Entwurf.
 * Fehlt dem fertigen Entwurf die Methoden-Karte, wird sie mit einem kurzen Aufruf nachgeholt (`generateMethodenKarte`);
 * ebenso fehlende Endbedingungen der Rolle (`generateEndbedingungen`, 04.12.2026).
 */
export async function generateScenarioDraft(
  args: ScenarioDraftArgs
): Promise<SimulationScenario> {
  let previousIssues: string | undefined;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const response = await ai.generate({
      // W1-5: Briefing, Ziele, Hinweise in Du-Form; die Rede der Spielfigur folgt der Situation.
      system: anredeBlock({ rollenspiel: true }),
      prompt: buildScenarioGeneratorPrompt({ ...args, previousIssues }),
      config: { maxOutputTokens: 16_384 },
    });
    const text = response.text ?? '';
    try {
      let entwurf = fertigerEntwurf(parseDraftJson(text), args);
      if (!entwurf.candidateBriefing.methode) {
        const karte = await generateMethodenKarte(entwurf);
        if (karte) entwurf = { ...entwurf, candidateBriefing: { ...entwurf.candidateBriefing, methode: karte } };
      }
      if (!entwurf.personaDna.endbedingungen?.some((x) => x.trim())) {
        const ende = await generateEndbedingungen(entwurf);
        if (ende) entwurf = { ...entwurf, personaDna: { ...entwurf.personaDna, endbedingungen: ende } };
      }
      return entwurf;
    } catch (e) {
      previousIssues = e instanceof Error ? e.message : String(e);
      if (attempt === 2) {
        throw new Error(`Generator-Entwurf auch im 2. Versuch ungültig:\n${previousIssues}`);
      }
    }
  }
  throw new Error('unreachable');
}
