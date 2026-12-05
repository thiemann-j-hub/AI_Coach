'use client';

/**
 * „Diese Stelle noch einmal üben“ (Nordskills-Auswertung, Schritt 3, 05.12.2026) — im Kasten „Größter Hebel“.
 * Nach dem Klick klappt darunter auf (keine neue Seite): der Satz der Rolle vor der Stelle, der erste Versuch aus dem
 * Gespräch, daneben der neue Versuch, darunter der kurze Vergleich. Bis zu drei neue Versuche, ohne Credit; die
 * Punktzahl ändert sich nicht. Die Stelle findet dieselbe Funktion wie auf dem Server (`findeHebelStelle`).
 */

import React, { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import { NOCHMAL_MAX_VERSUCHE, NOCHMAL_MAX_ZEICHEN, findeHebelStelle, type NochmalVersuch } from '@/lib/simulation/nochmal';
import { cx, type SimEvalTurn } from './eval-teile';

/** Antwort der Route /api/simulation/nochmal, wie die Seite sie braucht. */
export type NochmalAntwort = { ok: true; versuch: NochmalVersuch; frei: number } | { ok: false; code?: string | null };

export function EvalNochmal(props: {
  nextStep: string;
  turns: SimEvalTurn[] | null;
  personaName: string | null;
  /** Schon gespeicherte neue Versuche dieses Laufs (beim Wiederkommen stehen sie wieder da). */
  anfang: NochmalVersuch[];
  onSenden: (text: string) => Promise<NochmalAntwort>;
}) {
  const { t } = useTranslation();
  const ts = t.simulation;
  const stelle = useMemo(() => findeHebelStelle(props.nextStep, props.turns, props.personaName), [props.nextStep, props.turns, props.personaName]);
  const [versuche, setVersuche] = useState<NochmalVersuch[]>(props.anfang);
  const [offen, setOffen] = useState(props.anfang.length > 0);
  const [schreibt, setSchreibt] = useState(props.anfang.length === 0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [fehler, setFehler] = useState(false);

  if (!stelle) return null;
  const letzter = versuche.length ? versuche[versuche.length - 1] : null;
  const frei = Math.max(0, NOCHMAL_MAX_VERSUCHE - versuche.length);

  const senden = async () => {
    const neu = text.trim();
    if (neu.length < 2 || busy) return;
    setBusy(true);
    setFehler(false);
    try {
      const r = await props.onSenden(neu);
      if (r.ok) {
        setVersuche((v) => [...v, r.versuch]);
        setText('');
        setSchreibt(false);
      } else if (r.code === 'LIMIT') {
        setSchreibt(false);
      } else {
        setFehler(true);
      }
    } catch {
      setFehler(true);
    } finally {
      setBusy(false);
    }
  };

  if (!offen) {
    return (
      <button
        type="button"
        onClick={() => setOffen(true)}
        className="pn-none mt-3 inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-background/70 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10"
        data-testid="nochmal-start"
      >
        <RotateCcw className="h-4 w-4" aria-hidden /> {ts.nochmalStart}
      </button>
    );
  }

  return (
    <div className="pn-none mt-3 space-y-3 rounded-xl border border-border bg-background/70 p-3" data-testid="nochmal-panel">
      {stelle.vorher && (
        <div>
          <div className="text-xs text-muted-foreground">{ts.nochmalSaid.replace('{name}', props.personaName ?? ts.nochmalCounterpart)}</div>
          <p className="text-sm leading-relaxed">„{stelle.vorher}“</p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="pn-none rounded-lg border border-border px-3 py-2">
          <div className="text-xs text-muted-foreground mb-1">{ts.nochmalFirst}</div>
          <p className="text-sm leading-relaxed">„{stelle.erster}“</p>
        </div>
        {letzter && (
          <div className="pn-none rounded-lg border border-primary/40 px-3 py-2" data-testid="nochmal-versuch">
            <div className="text-xs text-primary mb-1">{ts.nochmalAttempt.replace('{n}', String(versuche.length + 1))}</div>
            <p className="text-sm leading-relaxed">„{letzter.text}“</p>
          </div>
        )}
      </div>
      {letzter && (
        <div
          className={cx(
            'pn-none rounded-lg border px-3 py-2',
            letzter.wirksamer ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'
          )}
          data-testid="nochmal-rueckmeldung"
        >
          <div
            className={cx(
              'text-xs font-semibold mb-0.5 flex items-center gap-1',
              letzter.wirksamer ? 'text-emerald-800 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-400'
            )}
          >
            {letzter.wirksamer ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden />}
            {letzter.wirksamer ? ts.nochmalBetter : ts.nochmalNotYet}
          </div>
          <p className="text-sm leading-relaxed">
            {letzter.besser}
            {letzter.offen ? ` ${letzter.offen}` : ''}
          </p>
        </div>
      )}
      {schreibt && frei > 0 ? (
        <div className="space-y-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={ts.nochmalPlaceholder}
            aria-label={ts.nochmalLabel}
            rows={3}
            maxLength={NOCHMAL_MAX_ZEICHEN}
            disabled={busy}
            className="pn-field w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            data-testid="nochmal-text"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={senden}
              disabled={busy || text.trim().length < 2}
              className="pn-none inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              data-testid="nochmal-senden"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {busy ? ts.nochmalBusy : ts.nochmalSubmit}
            </button>
            <span className="text-xs text-muted-foreground">{ts.nochmalHint}</span>
          </div>
          {fehler && (
            <p className="text-xs text-destructive" role="alert" data-testid="nochmal-fehler">
              {ts.nochmalError}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {frei > 0 ? (
            <button
              type="button"
              onClick={() => setSchreibt(true)}
              className="pn-none inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium hover:bg-muted"
              data-testid="nochmal-weiter"
            >
              <RotateCcw className="h-4 w-4" aria-hidden /> {ts.nochmalAgain}
            </button>
          ) : null}
          <span className="text-xs text-muted-foreground" data-testid="nochmal-hinweis">
            {frei > 0 ? ts.nochmalHint : ts.nochmalLimit}
          </span>
        </div>
      )}
    </div>
  );
}
