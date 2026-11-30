import "server-only";

import { readItem, usageContainer } from "@/lib/cosmos";
import { logger } from "@/lib/logger";
import { REFUNDS_PER_MONTH, refundMonthKey } from "@/lib/refund-affordance";

/**
 * Zähler der Credit-Rückgaben durch Löschen, je Person und Kalendermonat (Owner-Entscheid 30.11.2026).
 *
 * Warum ein eigenes Dokument: Die gelöschte Analyse ist wirklich weg (S1), an ihr lässt sich nichts zählen.
 * Ablage: Container `usage` (Partition = id), ein Dokument je Person und Monat, `<uid>_rueckgaben_<JJJJ-MM>`.
 *   - Es trägt `uid`: Die Konto-Löschung nimmt es mit (account-delete.ts fragt `usage` nach `c.uid`).
 *   - „Lernverlauf löschen“ fasst `usage` nicht an: Der Zähler lässt sich so nicht zurücksetzen.
 *   - Es läuft von selbst aus (`ttl`, 40 Tage nach der letzten Änderung, also immer erst nach Monatsende).
 * Inhalt: nur Person, Monat und Anzahl. Keine Kennung einer Analyse.
 *
 * Ablauf in /api/runs/delete: Erst NACH dem Löschen nimmt der Aufruf einen Platz (`rueckgabePlatzNehmen`), dann gibt
 * er den Credit zurück. Scheitert die Rückgabe, gibt er den Platz wieder frei: Gezählt bleibt nur, was wirklich
 * zurückkam. Das Nehmen ist eine einzige Datenbank-Operation mit Bedingung („nur wenn noch unter der Grenze“);
 * zwei Löschungen zur selben Zeit können die Grenze deshalb nicht überschreiten.
 *
 * Fail-offen: Der Zähler schützt vor Ausnutzen, er ist keine Buchführung. Ist die Datenbank dafür nicht erreichbar,
 * läuft die Rückgabe wie früher (Protokollzeile), statt jemandem den Credit vorzuenthalten.
 */
export const RUECKGABE_ZAEHLER_DOC_TYPE = "rueckgabe-zaehler" as const;

/** 40 Tage: länger als jeder Monat, das Dokument verschwindet also nie vor dem Monatsende. */
const ZAEHLER_TTL_SEKUNDEN = 40 * 24 * 60 * 60;

interface RueckgabeZaehler {
  id: string;
  uid: string;
  docType: typeof RUECKGABE_ZAEHLER_DOC_TYPE;
  /** Kalendermonat in deutscher Ortszeit, „JJJJ-MM“. */
  monat: string;
  anzahl: number;
  updatedAt: string;
  ttl: number;
}

export function rueckgabeZaehlerId(uid: string, monat: string): string {
  return `${uid}_rueckgaben_${monat}`;
}

/** Schon gezählte Rückgaben der Person im laufenden Monat. Wirft nie; bei einem Lesefehler 0 (siehe oben). */
export async function rueckgabenImMonat(uid: string, nowMs: number = Date.now()): Promise<number> {
  const id = rueckgabeZaehlerId(uid, refundMonthKey(nowMs));
  try {
    const doc = await readItem<RueckgabeZaehler>(usageContainer(), id, id);
    return typeof doc?.anzahl === "number" && doc.anzahl > 0 ? doc.anzahl : 0;
  } catch (e) {
    logger.apiError("credits/rueckgabe-zaehler", e, { schritt: "lesen" });
    return 0;
  }
}

export type RueckgabePlatz =
  /** Platz genommen: Die Rückgabe zählt als eine der erlaubten im Monat. */
  | { ergebnis: "genommen"; monat: string }
  /** Die Grenze ist erreicht: keine Rückgabe. */
  | { ergebnis: "voll"; monat: string }
  /** Der Zähler war nicht erreichbar: Die Rückgabe läuft trotzdem, ungezählt. */
  | { ergebnis: "ungezaehlt"; monat: string };

/**
 * Einen der Plätze des Monats nehmen. Eine Operation mit Bedingung in der Datenbank: Sie erhöht nur, solange die
 * Anzahl unter der Grenze liegt. Wirft nie.
 */
export async function rueckgabePlatzNehmen(uid: string, nowMs: number = Date.now()): Promise<RueckgabePlatz> {
  const monat = refundMonthKey(nowMs);
  const id = rueckgabeZaehlerId(uid, monat);
  const jetzt = new Date(nowMs).toISOString();
  const erhoehen = () =>
    usageContainer()
      .item(id, id)
      .patch({
        condition: `from c where c.anzahl < ${REFUNDS_PER_MONTH}`,
        operations: [
          { op: "incr", path: "/anzahl", value: 1 },
          { op: "set", path: "/updatedAt", value: jetzt },
        ],
      });
  try {
    try {
      await erhoehen();
      return { ergebnis: "genommen", monat };
    } catch (err: any) {
      if (err?.code === 412) return { ergebnis: "voll", monat };
      if (err?.code !== 404) throw err;
    }
    // Erste Rückgabe des Monats: Dokument anlegen.
    const doc: RueckgabeZaehler = { id, uid, docType: RUECKGABE_ZAEHLER_DOC_TYPE, monat, anzahl: 1, updatedAt: jetzt, ttl: ZAEHLER_TTL_SEKUNDEN };
    try {
      await usageContainer().items.create(doc);
      return { ergebnis: "genommen", monat };
    } catch (err: any) {
      if (err?.code !== 409) throw err;
    }
    // Ein gleichzeitiger Aufruf hat es eben angelegt: noch einmal mit Bedingung erhöhen.
    try {
      await erhoehen();
      return { ergebnis: "genommen", monat };
    } catch (err: any) {
      if (err?.code === 412) return { ergebnis: "voll", monat };
      throw err;
    }
  } catch (e) {
    logger.apiError("credits/rueckgabe-zaehler", e, { schritt: "nehmen" });
    return { ergebnis: "ungezaehlt", monat };
  }
}

/** Platz wieder freigeben, weil die Rückgabe scheiterte. Wirft nie. */
export async function rueckgabePlatzFreigeben(uid: string, monat: string): Promise<void> {
  const id = rueckgabeZaehlerId(uid, monat);
  try {
    await usageContainer()
      .item(id, id)
      .patch({
        condition: "from c where c.anzahl > 0",
        operations: [
          { op: "incr", path: "/anzahl", value: -1 },
          { op: "set", path: "/updatedAt", value: new Date().toISOString() },
        ],
      });
  } catch (e: any) {
    // 404 oder 412: nichts freizugeben.
    if (e?.code === 404 || e?.code === 412) return;
    logger.apiError("credits/rueckgabe-zaehler", e, { schritt: "freigeben" });
  }
}
