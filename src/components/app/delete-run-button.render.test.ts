import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * Monatsgrenze der Rückgabe (Owner-Entscheid 30.11.2026): Der Löschknopf verspricht nur, was der Server tut.
 * Im Fenster mit freiem Platz: „Löschen & Credit zurück“. Im Fenster, Grenze erreicht: schlichtes „Löschen“ und
 * der ruhige Satz darunter. Fenster abgelaufen: schlichtes „Löschen“, kein Satz.
 */
vi.mock("@/i18n/useTranslation", async () => {
  const de = (await import("@/i18n/dictionaries/de.json")).default;
  return { useTranslation: () => ({ t: de, locale: "de" }) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/api-client", () => ({ authFetch: vi.fn() }));

import { DeleteRunButton } from "./delete-run-button";

const SATZ = "Diesen Monat hast Du schon 3 Analysen mit Credit-Rückgabe gelöscht. Löschen geht weiter, der Credit bleibt verbraucht.";
const vor = (ms: number) => new Date(Date.now() - ms).toISOString();
const render = (props: Partial<Parameters<typeof DeleteRunButton>[0]>) =>
  renderToStaticMarkup(createElement(DeleteRunButton, { sessionId: "sitzung-aaaa-1111", runId: "lauf-0000-0001", createdAt: vor(60_000), ...props }));

describe("Löschknopf und Monatsgrenze der Rückgabe", () => {
  it("im Fenster mit freiem Platz: verspricht die Rückgabe und nennt die Uhrzeit", () => {
    const html = render({ refundOnDelete: true, refundLimitReached: false });
    expect(html).toContain("Löschen &amp; Credit zurück");
    expect(html).toContain("Erstattung bis");
    expect(html).not.toContain("Diesen Monat");
  });

  it("im Fenster, Grenze erreicht: kein Versprechen, dafür der ruhige Satz mit der Zahl", () => {
    const html = render({ refundOnDelete: true, refundLimitReached: true });
    expect(html).not.toContain("Löschen &amp; Credit zurück");
    expect(html).not.toContain("Credit kommt zurück");
    expect(html).not.toContain("Erstattung bis");
    // Der Satz steht genau einmal da (sichtbar unter dem Knopf, nicht noch einmal als Tooltip).
    expect(html.split(SATZ).length - 1).toBe(1);
    expect(html).not.toContain("title=");
    expect(html).not.toContain("{max}");
    // Löschen bleibt möglich.
    expect(html).toContain(">Löschen</button>");
  });

  it("Fenster abgelaufen: schlichtes Löschen, kein Hinweis auf die Grenze", () => {
    const html = render({ refundOnDelete: true, refundLimitReached: true, createdAt: vor(11 * 60_000) });
    expect(html).not.toContain("Diesen Monat");
    expect(html).not.toContain("Löschen &amp; Credit zurück");
  });

  it("nie erstattbarer Lauf: schlichtes Löschen, kein Hinweis", () => {
    const html = render({ refundOnDelete: false, refundLimitReached: true });
    expect(html).not.toContain("Diesen Monat");
    expect(html).not.toContain("Löschen &amp; Credit zurück");
  });
});
