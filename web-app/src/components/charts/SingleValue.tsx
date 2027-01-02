'use client';

import { useLocale } from 'next-intl';
import { APP_TIME_ZONE } from '@/config/time';
import type { Range } from '@/types/thresholds';
import { valueScale, type LimitLine } from './chart-data';
import { ChartKeys } from './ChartKeys';
import { ZONE_COLOR, levelColor, renderDot } from './chart-parts';

/** Un análisis con una sola medición: no hay evolución que dibujar, sino dónde cae respecto a los límites. */
export function SingleValue({ value, unit, at, status, zone, lines, zoneLabel, note }: {
  value: number;
  unit: string;
  /** Fecha (ISO). */
  at: string;
  status?: string;
  zone: Range | null;
  lines: LimitLine[];
  /** Cómo se llama la franja: «Dentro de tus límites». */
  zoneLabel: string;
  note?: string;
}) {
  const locale = useLocale();
  const scale = valueScale(value, zone, lines);
  const percent = (v: number) => `${scale!.at(v) * 100}%`;
  const from = scale && zone?.min != null ? scale.at(zone.min) : 0;
  const to = scale && zone?.max != null ? scale.at(zone.max) : 1;

  return (
    <div data-testid="single-value" className="py-2">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="whitespace-nowrap text-3xl font-bold tabular-nums">
          {value.toLocaleString(locale)}<span className="ml-1.5 text-sm font-normal text-muted-foreground">{unit}</span>
        </span>
        <span className="text-xs text-muted-foreground">
          {new Date(at).toLocaleString(locale, { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
        </span>
      </p>
      {scale && (
        <>
          <div className="relative mt-6 h-3.5 rounded-full border border-border bg-muted/50">
            <div className="absolute inset-y-0" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%`, background: ZONE_COLOR }} />
            {lines.map(({ y, level }) => (
              <span key={y} className="absolute -inset-y-1.5 -ml-px w-0.5" style={{ left: percent(y), background: levelColor(level) }} />
            ))}
            <svg aria-hidden width="22" height="22" className="absolute -top-[5px] -ml-[11px]" style={{ left: percent(value) }}>
              {renderDot({ cx: 11, cy: 11, payload: { timestamp: 0, value_status: status } }, 'value', 'var(--chart-systolic)', true)}
            </svg>
          </div>
          {/* Los de alerta, en otra línea: pueden estar casi pegados a los de aviso. */}
          {(['warning', 'danger'] as const).map(level => lines.some(l => l.level === level) && (
            <div key={level} className="relative mt-1.5 h-4 text-xs font-bold">
              {lines.filter(l => l.level === level).map(({ y }) => (
                <span key={y} className="absolute -translate-x-1/2" style={{ left: percent(y), color: levelColor(level) }}>{y.toLocaleString(locale)}</span>
              ))}
            </div>
          ))}
          <ChartKeys zone={zoneLabel} />
        </>
      )}
      {note && <p className="mt-4 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
