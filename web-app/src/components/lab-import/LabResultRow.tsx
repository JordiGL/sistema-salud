'use client';

import { useId, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { outOfRange, type LabRange } from '@/lib/lab/match';
import type { ReviewedRow, RowEdit } from '@/lib/lab/review';

/** Sin fondo teñido: en claro, el ámbar sobre ámbar no llega al contraste mínimo (4,5:1). */
const WARNING_BADGE = 'border-metric-warning/40 bg-card text-metric-warning';

/** «12 – 18», «máx. 35» o «mín. 40», según los límites que haya. */
function useRangeText() {
  const t = useTranslations('LabImport');
  const { number } = useFormatter();
  const n = (value: number) => number(value, { maximumFractionDigits: 3 });
  return ({ min, max }: LabRange, kind: 'range' | 'warns'): string | null => {
    if (min !== null && max !== null) return t(`${kind}.both`, { min: n(min), max: n(max) });
    if (min !== null) return t(`${kind}.min`, { min: n(min) });
    if (max !== null) return t(`${kind}.max`, { max: n(max) });
    return null;
  };
}

/**
 * Un resultado del análisis. Sin marcar ocupa una línea (nombre y valor); al marcarlo sale el
 * campo para corregirlo y la línea del PDF. Lo que hay que mirar se ve siempre.
 */
export function LabResultRow({ reviewed, onChange }: { reviewed: ReviewedRow; onChange: (edit: RowEdit) => void }) {
  const t = useTranslations('LabImport');
  const { number } = useFormatter();
  const rangeText = useRangeText();
  const id = useId();
  const [editingWarning, setEditingWarning] = useState(false);
  const { row, text, value, checked, saved, warning, error } = reviewed;
  const locked = row.change === 'locked';
  const show = (n: number) => number(n, { maximumFractionDigits: 3 });
  const outside = value === null ? null : outOfRange(value, row.range);
  const limit = outside === 'low' ? row.range.min : row.range.max;
  const normal = rangeText(row.range, 'range');
  const showDetail = checked || row.doubts.length > 0;

  const badge = outside && limit !== null && (
    <Badge className={WARNING_BADGE}>
      <AlertTriangle size={11} aria-hidden /> {t(outside, { limit: show(limit) })}
    </Badge>
  );

  return (
    <li className="flex gap-3 px-3 py-3 sm:px-4">
      <input
        type="checkbox"
        id={id}
        checked={checked}
        disabled={locked}
        onChange={(e) => onChange({ checked: e.target.checked })}
        className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
      />
      <div className="grid min-w-0 flex-1 gap-x-6 gap-y-2 sm:grid-cols-[minmax(0,1fr)_16rem] sm:grid-rows-[auto_1fr]">
        <div className={`min-w-0 space-y-1 ${checked ? '' : 'sm:col-span-2'}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <label htmlFor={id} className={`min-w-0 flex-1 basis-32 font-medium ${locked ? 'text-muted-foreground' : 'cursor-pointer'}`}>
              {row.name}
            </label>
            {!checked && (
              <span className="ml-auto flex shrink-0 items-center gap-3">
                <span className="text-sm tabular-nums">
                  {show(row.value)} <span className="text-muted-foreground">{row.unit}</span>
                </span>
                {badge}
              </span>
            )}
          </div>
          <p className={`break-words text-xs text-muted-foreground ${showDetail ? '' : 'hidden sm:block'}`}>{t('inPdf', { line: row.line })}</p>
          {row.doubts.map((doubt) => (
            <p key={doubt} className="flex items-start gap-1.5 text-xs font-medium text-metric-warning">
              <AlertTriangle size={13} aria-hidden className="mt-0.5 shrink-0" />
              {t(`doubts.${doubt}`, { value: show(row.value), thousands: show(row.value * 1000) })}
            </p>
          ))}
          {saved !== null && <p className="text-xs font-medium text-metric-warning">{t('alreadySaved', { value: show(saved), unit: row.unit })}</p>}
          {locked && <p className="text-xs text-muted-foreground">{t('locked')}</p>}
          {checked && row.change === 'enable' && <p className="text-xs text-muted-foreground">{t('willEnable')}</p>}
          {checked && row.change === 'restore' && <p className="text-xs text-muted-foreground">{t('willRestore')}</p>}
        </div>

        {checked && (
          <div className="space-y-1.5 sm:col-start-2 sm:row-span-2 sm:row-start-1">
            <div className="flex items-center gap-2">
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                value={text}
                onChange={(e) => onChange({ value: e.target.value })}
                aria-label={`${row.name} (${row.unit})`}
                aria-invalid={error !== null}
                aria-describedby={error ? `${id}-error` : undefined}
                className={`h-9 w-24 bg-background text-center font-medium tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none ${error ? 'border-metric-alert' : ''}`}
              />
              <span className="text-sm text-muted-foreground">{row.unit}</span>
            </div>
            {badge || (normal && <p className="text-xs text-muted-foreground">{normal}</p>)}
            {error && (
              <p id={`${id}-error`} role="alert" className="text-xs font-medium text-metric-alert">
                {t(`rowErrors.${error}`, { min: show(row.min), max: show(row.max) })}
              </p>
            )}
          </div>
        )}

        {/* Debajo del valor en el móvil; en el ordenador, bajo el nombre. */}
        {checked && row.change === 'create' && (
          <div className="space-y-1 sm:col-start-1 sm:row-start-2">
            <p className="text-xs text-muted-foreground">
              {t('willCreate')} {rangeText(warning, 'warns') ?? t('noWarnings')}{' '}
              <button
                type="button"
                aria-expanded={editingWarning}
                aria-label={editingWarning ? undefined : t('changeWarnings', { name: row.name })}
                onClick={() => setEditingWarning(!editingWarning)}
                className="rounded-sm font-medium text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t(editingWarning ? 'done' : 'change')}
              </button>
            </p>
            {editingWarning && (
              <div className="flex flex-wrap gap-3 pt-1 animate-in fade-in duration-200">
                {(['min', 'max'] as const).map((side) => (
                  <label key={side} className="space-y-1 text-xs font-medium">
                    <span className="block">{t(side === 'min' ? 'warnBelow' : 'warnAbove')}</span>
                    <NumberInput
                      aria-label={`${row.name} · ${t(side === 'min' ? 'warnBelow' : 'warnAbove')}`}
                      value={warning[side]}
                      onChange={(next) => onChange({ [side]: next })}
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** Un límite: se puede borrar (sin él no avisa) y escribir a medias, sin que el campo salte. */
function NumberInput({ value, onChange, ...props }: { value: number | null; onChange: (text: string) => void; 'aria-label': string }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  return (
    <Input
      type="number"
      inputMode="decimal"
      step="any"
      {...props}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value);
      }}
      className="h-9 w-24 bg-background text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
    />
  );
}
