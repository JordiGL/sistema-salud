'use client';

import { useMemo } from 'react';
import { useLocale } from 'next-intl';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceLine } from 'recharts';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { ThresholdConfig } from '@/types/thresholds';
import { activeTrend, rangeLevels, weightTrendLimits, type MetricStatuses } from '@/lib/thresholds';
import { NEVER_ZERO } from '@/lib/report';
import { axisTicks, dateTicks, fitDomain, isDenseChart, movingAverage, TREND_DAYS } from '@/lib/chart-utils';
import { XAxisTick, levelColor, renderDot, type DotProps } from '@/components/charts/chart-parts';
import type { ChartPoint, MetricChartConfig } from '@/components/charts/chart-types';

// Tamaño fijo, a ancho de A4: en pantalla se escala con el SVG.
const WIDTH = 680;
const HEIGHT = 240;

/** Gráfica de una medida para el informe: sin filtros ni interacción, lista para imprimir. */
export function ReportChart({ config, metrics, allMetrics, events, statuses, thresholds }: {
  config: MetricChartConfig;
  /** Registros del periodo con esta medida, del más antiguo al más reciente. */
  metrics: Metric[];
  /** Todos los registros: la regla del peso mira también los anteriores al periodo. */
  allMetrics: Metric[];
  events: HealthEvent[];
  statuses: Map<string, MetricStatuses>;
  thresholds: ThresholdConfig;
}) {
  const locale = useLocale();
  const { series } = config;
  const isWeight = series.some(s => s.statusKey === 'weight');

  const { data, dense, referenceLines, yDomain } = useMemo(() => {
    const trend = isWeight ? activeTrend(thresholds.weight) : null;
    const lossLimits = trend ? weightTrendLimits(allMetrics, trend) : null;
    const points: ChartPoint[] = metrics.map(m => {
      const point: ChartPoint = { ...m, timestamp: new Date(m.createdAt).getTime() };
      for (const s of series) {
        const statusKey = s.statusKey ?? s.thresholdKey;
        point[s.key] = s.getValue(m);
        if (statusKey) point[`${s.key}_status`] = statuses.get(m.id)?.[statusKey];
      }
      const limits = lossLimits?.get(m.id);
      if (limits) { point.lossWarning = limits.warning; point.lossDanger = limits.danger; }
      return point;
    });
    const isDense = isDenseChart(points.length, false);
    if (isDense) {
      for (const s of series) {
        const avg = movingAverage(points.map(p => ({ timestamp: p.timestamp, value: p[s.key] as number | null })), TREND_DAYS);
        points.forEach((p, i) => { p[`${s.key}_trend`] = avg[i]; });
      }
    }
    const lines = new Map<number, 'warning' | 'danger'>();
    for (const s of series) {
      const levels = s.levels ?? (s.thresholdKey ? rangeLevels(thresholds[s.thresholdKey]) : null);
      if (!levels) continue;
      const { warning, danger } = levels;
      for (const v of [warning.min, warning.max]) if (v !== null && !lines.has(v)) lines.set(v, 'warning');
      for (const v of [danger.min, danger.max]) if (v !== null) lines.set(v, 'danger');
    }
    const refs = [...lines.entries()].map(([y, level]) => ({ y, level }));
    const zeroCounts = !series.some(s => s.thresholdKey && NEVER_ZERO.includes(s.thresholdKey));
    const values = points.flatMap(p => series.map(s => p[s.key])).filter((v): v is number => typeof v === 'number' && (v > 0 || zeroCounts));
    for (const p of points) for (const v of [p.lossWarning, p.lossDanger]) if (typeof v === 'number') values.push(v);
    return { data: points, dense: isDense, referenceLines: refs, yDomain: fitDomain(values, refs.map(r => r.y), config.yScale) };
  }, [metrics, allMetrics, series, statuses, thresholds, isWeight, config.yScale]);

  if (data.length === 0) return null;
  const start = data[0].timestamp;
  const end = data[data.length - 1].timestamp;
  const dates = dateTicks(start, end, 6);
  const [yMin, yMax] = yDomain;
  const yTicks = typeof yMin === 'number' && typeof yMax === 'number' ? axisTicks(yMin, yMax) : undefined;
  const chartEvents = events.filter(e => {
    const time = new Date(e.date || e.createdAt).getTime();
    return time >= start && time <= end;
  });

  return (
    // El SVG tiene viewBox: a ancho completo se ve igual en pantalla y en papel.
    <div className="w-full [&_.recharts-wrapper]:!w-full [&_.recharts-wrapper]:!h-auto [&_svg]:w-full [&_svg]:h-auto">
      <LineChart width={WIDTH} height={HEIGHT} data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" opacity={0.35} vertical={false} stroke="var(--muted-foreground)" />
        <XAxis
          dataKey="timestamp"
          type="number"
          domain={['dataMin', 'dataMax']}
          ticks={dates.ticks}
          height={dates.unit === 'month' ? 42 : 30}
          tick={({ x, y, payload }) => (
            <XAxisTick x={Number(x)} y={Number(y)} payload={payload} locale={locale} unit={dates.unit} first={payload.value === dates.ticks[0]} />
          )}
          interval={0}
          axisLine={false}
          tickLine={false}
        />
        <YAxis width={44} domain={yDomain} ticks={yTicks} interval={0} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />

        {referenceLines.map(({ y, level }) => (
          <ReferenceLine key={`th-${y}`} y={y} stroke={levelColor(level)} strokeDasharray="6 4" strokeOpacity={0.5} ifOverflow="hidden"
            label={{ value: y, position: 'right', fontSize: 10, fontWeight: 700, fill: levelColor(level) }} />
        ))}
        {chartEvents.map(e => (
          <ReferenceLine key={e.id} x={new Date(e.date || e.createdAt).getTime()} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="3 3" />
        ))}

        {isWeight && (['lossWarning', 'lossDanger'] as const).map(key => (
          <Line key={key} type="linear" dataKey={key} stroke={levelColor(key === 'lossDanger' ? 'danger' : 'warning')} strokeDasharray="6 4"
            strokeWidth={1.5} dot={false} activeDot={false} isAnimationActive={false} connectNulls
            // Su valor a la derecha del final, como los límites de las demás gráficas.
            label={({ x, y, value, index }) => index === data.findLastIndex(p => p[key] != null) && value != null
              ? <text key={key} x={Number(x) + 5} y={Number(y) + 3} fontSize={10} fontWeight={700} fill={levelColor(key === 'lossDanger' ? 'danger' : 'warning')}>{Number(value).toFixed(1)}</text>
              : <g key={`${key}-${index}`} />} />
        ))}
        {dense && series.map(s => (
          <Line key={`trend-${s.key}`} type="linear" dataKey={`${s.key}_trend`} stroke={s.color} strokeWidth={2.5} dot={false} activeDot={false} isAnimationActive={false} />
        ))}
        {series.map(s => (
          <Line
            key={s.key}
            type="linear"
            dataKey={s.key}
            stroke={dense ? 'transparent' : s.color}
            strokeWidth={2.5}
            dot={(props: DotProps) => renderDot(props, s.key, s.color, false, dense)}
            activeDot={false}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </div>
  );
}
