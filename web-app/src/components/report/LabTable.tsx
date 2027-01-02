'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Metric } from '@/types/metrics';
import type { Range, ThresholdConfig } from '@/types/thresholds';
import type { MetricStatuses } from '@/lib/thresholds';
import { valueChange } from '@/lib/stats';
import { StatusValue } from '@/components/ui/StatusValue';
import { chartPoints, limitLines, limitZone, valueScale, type LimitLine } from '@/components/charts/chart-data';
import { ZONE_COLOR, levelColor, renderDot } from '@/components/charts/chart-parts';
import type { MetricChartConfig } from '@/components/charts/chart-types';

interface Value {
  at: number;
  value: number;
  status?: string;
}

/** La forma de la evolución, cada una con su propia escala: no sirve para comparar medidas. */
function Sparkline({ values }: { values: Value[] }) {
  const [width, height, pad] = [130, 30, 6];
  const [start, end] = [values[0].at, values[values.length - 1].at];
  const low = Math.min(...values.map(v => v.value));
  const high = Math.max(...values.map(v => v.value));
  const dots = values.map(({ at, value, status }) => ({
    x: end > start ? pad + ((at - start) / (end - start)) * (width - 2 * pad) : width / 2,
    y: high > low ? pad + ((high - value) / (high - low)) * (height - 2 * pad) : height / 2,
    status,
  }));
  return (
    <svg aria-hidden className="sparkline inline-block" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <path d={dots.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')} fill="none" stroke="var(--chart-metric)" strokeWidth={1.5} strokeLinejoin="round" />
      {dots.map(({ x, y, status }, i) => {
        const out = status === 'warning' || status === 'danger';
        // Solo el último y los de fuera de límites: los demás taparían la línea.
        if (!out && i < dots.length - 1) return null;
        return renderDot({ cx: x, cy: y, payload: { id: String(i), timestamp: 0, value_status: status } }, 'value', 'var(--chart-metric)', false, out, { small: true });
      })}
    </svg>
  );
}

/** Dónde cae el último valor respecto a los límites. */
function MiniScale({ last, zone, lines }: { last: Value; zone: Range; lines: LimitLine[] }) {
  const [width, height, pad] = [130, 18, 6];
  const scale = valueScale(last.value, zone, lines);
  if (!scale) return null;
  const x = (v: number) => pad + scale.at(v) * (width - 2 * pad);
  const from = zone.min === null ? pad : x(zone.min);
  const to = zone.max === null ? width - pad : x(zone.max);
  return (
    <svg aria-hidden className="mini-scale inline-block" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <line x1={pad} x2={width - pad} y1={height / 2} y2={height / 2} stroke="var(--border)" strokeWidth={1.5} />
      <rect x={from} y={4} width={to - from} height={height - 8} fill={ZONE_COLOR} />
      {lines.map(({ y, level }) => <line key={y} x1={x(y)} x2={x(y)} y1={2} y2={height - 2} stroke={levelColor(level)} strokeWidth={1.5} />)}
      {renderDot({ cx: x(last.value), cy: height / 2, payload: { timestamp: 0, value_status: last.status } }, 'value', 'var(--chart-systolic)', false, false, { small: true })}
    </svg>
  );
}

/** Los análisis del periodo, uno por fila: veinte gráficas grandes de cuatro puntos no se leen. */
export function LabTable({ rows, statuses, thresholds }: {
  rows: {
    name: string;
    config: MetricChartConfig;
    /** Registros del periodo con esta medida, del más antiguo al más reciente. */
    metrics: Metric[];
  }[];
  statuses: Map<string, MetricStatuses>;
  thresholds: ThresholdConfig;
}) {
  const t = useTranslations('Report');
  const locale = useLocale();
  const label = t('labTable');
  const range = ({ min, max }: Range) => {
    const text = (v: number) => v.toLocaleString(locale);
    if (min !== null && max !== null) return `${text(min)} – ${text(max)}`;
    return min !== null ? `≥ ${text(min)}` : `≤ ${text(max!)}`;
  };

  return (
    <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" role="region" tabIndex={0} aria-label={label}>
      <table data-testid="lab-table" className="w-full text-left border-collapse">
        <caption className="pb-1 text-left font-semibold">{label}</caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th className="py-1.5 pr-2 font-semibold">{t('measure')}</th>
            <th className="py-1.5 px-2 font-semibold text-right">{t('last')}</th>
            <th className="py-1.5 px-2 font-semibold text-right">{t('change')}</th>
            <th className="py-1.5 px-2 font-semibold text-center">{t('charts')}</th>
            <th className="py-1.5 pl-2 font-semibold text-center">{t('withinLimits')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, config, metrics }) => {
            const [series] = config.series;
            const values = chartPoints(metrics, config.series, statuses).flatMap((p): Value[] => {
              const value = p[series.key];
              return typeof value === 'number' ? [{ at: p.timestamp, value, status: p[`${series.key}_status`] as string | undefined }] : [];
            });
            const last = values.at(-1);
            if (!last) return null;
            const change = valueChange(last.value, values.at(-2)?.value ?? null);
            const zone = limitZone(config.series, thresholds);
            return (
              <tr key={series.key} className="border-b border-border/60 break-inside-avoid">
                <td className="py-1.5 pr-2 font-medium">{name} <span className="text-xs text-muted-foreground">({config.unit})</span></td>
                <td className="py-1.5 px-2 text-right font-bold tabular-nums">
                  <StatusValue value={last.value.toLocaleString(locale)} status={last.status === 'warning' || last.status === 'danger' ? last.status : 'normal'} />
                </td>
                {/* Sin color: subir no es bueno ni malo por sí mismo. */}
                <td className="py-1.5 px-2 text-right tabular-nums">
                  {change === null ? '—' : change.toLocaleString(locale, { maximumFractionDigits: 6, signDisplay: 'exceptZero' })}
                </td>
                <td className="py-1 px-2 text-center">{values.length > 1 ? <Sparkline values={values} /> : '—'}</td>
                <td className="py-1 pl-2 text-center leading-none">
                  {zone ? (
                    <>
                      <MiniScale last={last} zone={zone} lines={limitLines(config.series, thresholds)} />
                      <span className="block text-[11px] text-muted-foreground tabular-nums whitespace-nowrap">{range(zone)}</span>
                    </>
                  ) : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
