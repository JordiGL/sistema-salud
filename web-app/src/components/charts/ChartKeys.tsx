import { useTranslations } from 'next-intl';
import { useSeriesLabel } from './useSeriesLabel';
import { ZONE_COLOR, renderDot } from './chart-parts';
import type { SVGProps } from 'react';
import type { Band, ChartSeries } from './chart-types';

/** Qué es cada cosa de la gráfica: la franja de los límites, los extremos de las barras y los avisos. */
export function ChartKeys({ zone, bars, band }: {
  /** Nombre de la franja, si la hay. */
  zone?: string;
  /** Las dos series de las barras de tensión. */
  bars?: ChartSeries[];
  /** Las barras del mínimo al máximo: qué abarca cada una y si lleva marcado el mínimo. */
  band?: { unit: Band['unit']; low: boolean };
}) {
  const t = useTranslations('Status');
  const tCharts = useTranslations('Charts');
  const seriesLabel = useSeriesLabel();
  const dot = (status: string | undefined, color: string, hollow = false) => (
    <svg aria-hidden width="14" height="14" className="shrink-0">
      {renderDot({ cx: 7, cy: 7, payload: { timestamp: 0, key_status: status } }, 'key', color, false, false, { hollow })}
    </svg>
  );
  const swatch = (rect: SVGProps<SVGRectElement>) => <svg aria-hidden width="14" height="14" className="shrink-0"><rect width="14" {...rect} /></svg>;
  const keys = [
    ...(zone ? [{ label: zone, mark: swatch({ height: 14, rx: 3, fill: ZONE_COLOR }) }] : []),
    ...(band ? [
      { label: tCharts('bandRange', { unit: band.unit }), mark: swatch({ height: 14, rx: 3, fill: 'var(--chart-diastolic)', opacity: 0.5 }) },
      { label: tCharts('stats.avg'), mark: swatch({ y: 5.5, height: 3, fill: 'var(--chart-systolic)' }) },
      ...(band.low ? [{ label: tCharts('stats.min'), mark: dot(undefined, 'var(--chart-systolic)') }] : []),
    ] : []),
    ...(bars ?? []).map((s, i) => ({ label: seriesLabel(s), mark: dot(undefined, s.color, i === 1) })),
    { label: t('warning'), mark: dot('warning', '') },
    { label: t('danger'), mark: dot('danger', '') },
  ];
  return (
    <ul data-testid="chart-keys" className="mt-2 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
      {keys.map(({ label, mark }) => <li key={label} className="flex items-center gap-1.5">{mark}{label}</li>)}
    </ul>
  );
}
