/**
 * Debrief 2.0 — deterministische Gesamtwertung der Gesprächssimulation
 * (Blueprint pulsenorth-ops/COACH-DEBRIEF-BLUEPRINT.md, Welle D1).
 *
 * GRUNDSATZ: Das LLM liefert Evidenz, Begründung und Einzel-Scores (1–4) —
 * die RECHNUNG (Gesamtscore, Bestehen, Labels, Deltas) passiert hier in Code,
 * damit sie nachvollziehbar, stabil und testbar ist (Lehre Deckungsbeitrag).
 *
 * EHRLICHKEIT statt 0-%-Strafe (bewusste Abgrenzung zu Synthesia Roleplay):
 * »nicht beobachtbar« drückt den Score nicht auf 0, sondern verkleinert die
 * Bewertungsbasis. Sind weniger als die Hälfte der Kompetenzen belegt, gibt es
 * KEIN Bestanden/Nicht bestanden, sondern das Urteil »Nicht bewertbar«.
 *
 * Pure & isomorph: läuft server- wie clientseitig (alte Simulationen ohne
 * gespeicherten Debrief werden beim Lesen nachgerechnet).
 */

export interface DebriefRubricInput {
  key: string;
  label: string;
  score: number | null; // 1–4 oder null = nicht beobachtbar
  /** B1: relatives Anker-Gewicht (Default 1 = alle gleich). */
  weight?: number;
}

export interface DebriefCheckpointInput {
  id: string;
  hit: boolean;
}

/** Erwartungslabel je Kompetenz (Score 1–4 bzw. nicht beobachtbar). */
export type ExpectationLabel =
  | "not-observable"
  | "below"
  | "approaching"
  | "meets"
  | "exceeds";

export type DebriefVerdict = "passed" | "failed" | "unrated";

/**
 * Bewertung 2.0 (Owner-GO 01.11.2026): Ergebnis des Gesprächs als eigene Größe, getrennt von der Punktzahl.
 * `ziel` = die Rolle hat das Gespräch beendet, weil ihre Endbedingung „Ziel erreicht“ galt (oder der Richter sah die
 * Szenario-Ziele erreicht); `abbruch` = die Rolle hat abgebrochen; `offen` = alles andere (Zeit, Verabschiedung, Person).
 * Paket 2, C6 (Owner-Entscheid 12.11.2026): Im Prüfungsmodus entscheidet das erreichte Ziel NICHT über das Urteil —
 * „bestanden“ gibt es dort nur mit der Mindestpunktzahl. Das Ergebnis bleibt als eigene Größe am Debrief stehen.
 */
export type DebriefErgebnis = "ziel" | "offen" | "abbruch";
export type DebriefVerdictGrund = "punkte" | "ziel" | "abbruch";

export interface DebriefAnchor {
  key: string;
  label: string;
  score: number | null;
  /** 0–100, null wenn nicht beobachtbar. */
  pct: number | null;
  expectation: ExpectationLabel;
  /** Welle 1: Gewicht in Prozent der beobachteten Anker (Summe 100); fehlt bei Alt-Läufen. */
  weightPct?: number | null;
  /** Welle 1: Beitrag dieses Ankers zur Gesamtnote in Punkten (von den 70 Anker-Punkten); fehlt bei Alt-Läufen. */
  contribution?: number | null;
}

export interface Debrief {
  /** 0–100, null wenn zu wenig beobachtbar (verdict "unrated"). */
  overall: number | null;
  verdict: DebriefVerdict;
  /** Bestehensgrenze in Prozent (aus dem Szenario, Default 60). */
  passMarkPct: number;
  /** Anteil belegter Kompetenzen 0–1 (Transparenz der Bewertungsbasis). */
  coverage: number;
  anchors: DebriefAnchor[];
  checkpointsHit: number;
  checkpointsTotal: number;
  /** Anteil Kompetenz- vs. Schlüsselmoment-Wertung an overall. */
  weights: { anchors: number; checkpoints: number };
  /** Rechenweg (N17, 11.10.2026): die beiden Teilwerte, gerundet; fehlt bei Alt-Läufen. */
  anchorPct?: number | null;
  checkpointPct?: number | null;
  /** Bewertung 2.0: Ergebnis des Gesprächs und worauf das Urteil beruht; fehlt bei Alt-Läufen. */
  ergebnis?: DebriefErgebnis | null;
  verdictGrund?: DebriefVerdictGrund;
  /** 04.12.2026: Prüfungsmodus ja oder nein; fehlt bei Läufen von davor. */
  pruefung?: boolean;
}

export interface DebriefDelta {
  overall: number | null; // Punkt-Differenz zum Vorversuch (null wenn unvergleichbar)
  anchors: Array<{ key: string; delta: number | null }>;
  prevOverall: number | null;
  prevAttempt: number;
}

export const DEFAULT_PASS_THRESHOLD = 0.6;
/** B2: Bestehensgrenze im Prüfungsmodus, wenn das Szenario keine eigene setzt. */
export const CHECK_PASS_THRESHOLD = 0.7;
const ANCHOR_WEIGHT = 0.7;
const CHECKPOINT_WEIGHT = 0.3;
/** Unter dieser Belegquote ist ein Urteil unseriös → "Nicht bewertbar". */
const MIN_COVERAGE_FOR_VERDICT = 0.5;

/** Score 1–4 → Prozent (1 = 0 %, 4 = 100 %). */
export function scoreToPct(score: number): number {
  const s = Math.min(4, Math.max(1, score));
  return Math.round(((s - 1) / 3) * 100);
}

export function expectationForScore(score: number | null): ExpectationLabel {
  if (score == null) return "not-observable";
  if (score >= 4) return "exceeds";
  if (score >= 3) return "meets";
  if (score >= 2) return "approaching";
  return "below";
}

export function computeDebrief(args: {
  rubric: DebriefRubricInput[];
  checkpoints: DebriefCheckpointInput[];
  passThreshold?: number;
  /** Bewertung 2.0: Ergebnis des Gesprächs (siehe DebriefErgebnis); fehlt = Alt-Lauf, Urteil nur aus Punkten. */
  ergebnis?: DebriefErgebnis | null;
  /**
   * Paket 2, C6 (Owner-Entscheid 12.11.2026): Prüfungsmodus. Das erreichte Ziel allein reicht dann nicht für
   * „bestanden“ — die Mindestpunktzahl (Bestehensgrenze des Prüfungsmodus) muss dazu erreicht sein.
   */
  pruefung?: boolean;
  /**
   * 04.12.2026: Hat die Rolle das Ziel freigegeben (`zielVonRolle`, tatsachen.ts)? `false` = nur der Richter sieht das
   * Ziel als erreicht: Dann bleibt das Ergebnis „ziel“ stehen, das Urteil kommt aber aus den Punkten. Vorher reichte
   * im Übungsmodus dieses eine Ja des Richters für „bestanden“, auch bei wenig Punkten. Fehlt = wie bisher.
   */
  zielVonRolle?: boolean;
}): Debrief {
  const passThreshold =
    typeof args.passThreshold === "number" &&
    args.passThreshold > 0 &&
    args.passThreshold < 1
      ? args.passThreshold
      : DEFAULT_PASS_THRESHOLD;

  const anchors: DebriefAnchor[] = args.rubric.map((r) => ({
    key: r.key,
    label: r.label,
    score: r.score,
    pct: r.score == null ? null : scoreToPct(r.score),
    expectation: expectationForScore(r.score),
    weightPct: null,
    contribution: null,
  }));

  const observed = anchors.filter((a) => a.pct != null);
  const coverage = anchors.length === 0 ? 0 : observed.length / anchors.length;
  // B1: gewichtetes Mittel über die BEOBACHTETEN Anker (Normalisierung über
  // deren Gewichtssumme — Ehrlichkeits-Prinzip unverändert: null verkleinert
  // die Basis statt auf 0 zu drücken). Ohne weights identisch zum alten Mittel.
  const weightByKey = new Map(
    args.rubric.map((r) => [
      r.key,
      typeof r.weight === "number" && r.weight > 0 ? r.weight : 1,
    ])
  );
  const observedWeightSum = observed.reduce(
    (s, a) => s + (weightByKey.get(a.key) ?? 1),
    0
  );
  const anchorPct =
    observed.length === 0 || observedWeightSum === 0
      ? null
      : observed.reduce(
          (s, a) => s + (a.pct as number) * (weightByKey.get(a.key) ?? 1),
          0
        ) / observedWeightSum;

  // Welle 1: Gewicht und Beitrag je beobachtetem Anker — derselbe Rechenweg wie anchorPct, nur aufgeteilt.
  const checkpointsTotalForMix = args.checkpoints.length;
  const ankerAnteil = checkpointsTotalForMix === 0 ? 1 : ANCHOR_WEIGHT;
  if (observedWeightSum > 0) {
    for (const a of anchors) {
      if (a.pct == null) continue;
      const w = (weightByKey.get(a.key) ?? 1) / observedWeightSum;
      a.weightPct = Math.round(w * 100);
      a.contribution = Math.round(ankerAnteil * w * a.pct);
    }
  }

  const checkpointsTotal = args.checkpoints.length;
  const checkpointsHit = args.checkpoints.filter((c) => c.hit).length;
  const checkpointPct =
    checkpointsTotal === 0 ? null : (checkpointsHit / checkpointsTotal) * 100;

  // Gesamt: gewichteter Mix; fehlt eine Seite komplett, trägt die andere allein.
  let overall: number | null = null;
  if (anchorPct != null && checkpointPct != null) {
    overall = Math.round(ANCHOR_WEIGHT * anchorPct + CHECKPOINT_WEIGHT * checkpointPct);
  } else if (anchorPct != null) {
    overall = Math.round(anchorPct);
  } else if (checkpointPct != null && coverage >= MIN_COVERAGE_FOR_VERDICT) {
    overall = Math.round(checkpointPct);
  }

  const passMarkPct = Math.round(passThreshold * 100);
  const ausPunkten: DebriefVerdict =
    overall == null || coverage < MIN_COVERAGE_FOR_VERDICT
      ? "unrated"
      : overall >= passMarkPct
        ? "passed"
        : "failed";
  // Bewertung 2.0: Die Punktzahl bleibt die Punktzahl (vergleichbar über Versuche). Das Urteil kennt zusätzlich das
  // Ergebnis: Hat die Rolle das Ziel freigegeben, ist der Lauf bestanden; hat sie abgebrochen, nicht bestanden.
  // Beides nur, wenn überhaupt ein Wert da ist — ohne Beobachtung bleibt es „nicht bewertbar“.
  // Paket 2, C6: Im Prüfungsmodus hebt das Ziel das Urteil nicht an. Dort entscheiden die Punkte (Grund „punkte“),
  // das Ergebnis „ziel“ steht daneben. Vorher genügte es, die Rolle zum Zustimmen zu bringen. Der Abbruch bleibt hart.
  let verdict = ausPunkten;
  let verdictGrund: DebriefVerdictGrund = "punkte";
  if (args.ergebnis === "ziel" && overall != null && !args.pruefung && args.zielVonRolle !== false) {
    verdict = "passed";
    verdictGrund = "ziel";
  } else if (args.ergebnis === "abbruch" && overall != null) {
    verdict = "failed";
    verdictGrund = "abbruch";
  }

  return {
    overall,
    verdict,
    passMarkPct,
    coverage: Math.round(coverage * 100) / 100,
    anchors,
    checkpointsHit,
    checkpointsTotal,
    weights: { anchors: ANCHOR_WEIGHT, checkpoints: CHECKPOINT_WEIGHT },
    anchorPct: anchorPct == null ? null : Math.round(anchorPct),
    checkpointPct: checkpointPct == null ? null : Math.round(checkpointPct),
    ...(args.ergebnis !== undefined ? { ergebnis: args.ergebnis ?? "offen", verdictGrund } : {}),
    ...(args.pruefung !== undefined ? { pruefung: args.pruefung } : {}),
  };
}

/** Vergleich zum Vorversuch — nur berichten, was wirklich vergleichbar ist. */
export function computeDelta(args: {
  current: Debrief;
  previous: Debrief;
  prevAttempt: number;
}): DebriefDelta {
  const prevByKey = new Map(args.previous.anchors.map((a) => [a.key, a]));
  return {
    overall:
      args.current.overall != null && args.previous.overall != null
        ? args.current.overall - args.previous.overall
        : null,
    anchors: args.current.anchors.map((a) => {
      const p = prevByKey.get(a.key);
      return {
        key: a.key,
        delta: a.pct != null && p?.pct != null ? a.pct - p.pct : null,
      };
    }),
    prevOverall: args.previous.overall,
    prevAttempt: args.prevAttempt,
  };
}
