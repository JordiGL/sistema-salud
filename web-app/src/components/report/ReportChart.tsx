'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceLine } from 'recharts';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { ThresholdConfig } from '@/types/thresholds';
import type { MetricStatuses } from '@/lib/thresholds';
import { axisTicks, fitDomain } from '@/lib/chart-utils';
import { ChartKeys } from '@/components/charts/ChartKeys';
import { ChartLayers } from '@/components/charts/ChartLayers';
import { SingleValue } from '@/components/charts/SingleValue';
import { LimitZone, SegmentLine, XAxisTick, levelColor, renderDot, type DotProps } from '@/components/charts/chart-parts';
import { chartPlot, chartPoints, limitLines, limitZone, weightLoss, withSegments, zeroCounts } from '@/components/charts/chart-data';
import type { MetricChartConfig } from '@/components/charts/chart-types';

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
  const t = useTranslations('Report');
  const { series, form, joinWithinHours } = config;

  const { points, plot, isWeight, referenceLines, zone, yDomain } = useMemo(() => {
    const loss = weightLoss(series, thresholds, allMetrics);
    const raw = withSegments(chartPoints(metrics, series, statuses, loss?.limits), { form, joinWithinHours });
    const refs = limitLines(series, thresholds);
    const zero = zeroCounts(series);
    const values = raw.flatMap(p => series.map(s => p[s.key])).filter((v): v is number => typeof v === 'number' && (v > 0 || zero));
    for (const p of raw) for (const v of [p.lossWarning, p.lossDanger]) if (typeof v === 'number') values.push(v);
    return {
      points: raw,
      plot: raw.length > 0 ? chartPlot(raw, config, { mobile: false, ticks: 6 }) : null,
      isWeight: loss !== null,
      referenceLines: refs,
      zone: form === 'points' || form === 'lab' ? limitZone(series, thresholds) : null,
      yDomain: fitDomain(values, refs.map(r => r.y), config.yScale),
    };
  }, [metrics, allMetrics, series, statuses, thresholds, form, joinWithinHours, config]);

  if (!plot) return null;
  const { mode, data } = plot;
  if (form === 'lab' && points.length === 1) {
    const [point] = points;
    return (
      <SingleValue value={Number(point[series[0].key])} unit={config.unit} at={String(point.createdAt)} status={point[`${series[0].key}_status`] as string | undefined}
        zone={zone} lines={referenceLines} zoneLabel={t('withinLimits')} />
    );
  }
  const band = mode === 'band' ? data[0].band : undefined;
  const shownZone = band ? null : zone;
  const [start, end] = plot.domain;
  const [yMin, yMax] = yDomain;
  const yTicks = typeof yMin === 'number' && typeof yMax === 'number' ? axisTicks(yMin, yMax) : undefined;
  const chartEvents = events.filter(e => {
    const time = new Date(e.date || e.createdAt).getTime();
    return time >= start && time <= end;
  });

  return (
    <>
      {/* El SVG tiene viewBox: a ancho completo se ve igual en pantalla y en papel. */}
      <div className="w-full [&_.recharts-wrapper]:!w-full [&_.recharts-wrapper]:!h-auto [&_svg]:w-full [&_svg]:h-auto">
        <LineChart width={WIDTH} height={HEIGHT} data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.35} vertical={false} stroke="var(--muted-foreground)" />
          <XAxis
            dataKey="timestamp"
            type="number"
            domain={plot.domain}
            ticks={plot.ticks}
            height={plot.tickUnit === 'month' ? 42 : 30}
            tick={({ x, y, payload }) => (
              <XAxisTick x={Number(x)} y={Number(y)} payload={payload} locale={locale} unit={plot.tickUnit} first={payload.value === plot.ticks[0]} />
            )}
            interval={0}
            axisLine={false}
            tickLine={false}
          />
          <YAxis width={44} domain={yDomain} ticks={yTicks} interval={0} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />

          {shownZone && <LimitZone zone={shownZone} />}
          {referenceLines.map(({ y, level }) => (
            <ReferenceLine key={`th-${y}`} y={y} stroke={levelColor(level)} strokeDasharray="6 4" strokeOpacity={0.5} ifOverflow="hidden"
              label={{ value: y, position: 'right', fontSize: 10, fontWeight: 700, fill: levelColor(level) }} />
          ))}
          {chartEvents.map(e => (
            <ReferenceLine key={e.id} x={new Date(e.date || e.createdAt).getTime()} stroke="var(--muted-foreground)" strokeOpacity={0.6} strokeDasharray="3 3" />
          ))}

          {isWeight && (['lossWarning', 'lossDanger'] as const).map(key => (
            <SegmentLine key={key} data={data} dataKey={key} stroke={levelColor(key === 'lossDanger' ? 'danger' : 'warning')} strokeDasharray="6 4" strokeWidth={1.5} endLabel />
          ))}
          <ChartLayers plot={plot} config={config} />
          {series.map(s => (
            <Line
              key={s.key}
              type="linear"
              dataKey={s.key}
              // Solo los puntos sueltos: lo demás lo dibuja ChartLayers.
              stroke="transparent"
              dot={mode === 'dots' || mode === 'lab' ? (props: DotProps) => renderDot(props, s.key, s.color, false) : false}
              activeDot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </div>
      {/* Fuera del bloque de arriba, que estira a todo el ancho los SVG que lleva dentro. */}
      {(shownZone || band || mode === 'pressure') && (
        <ChartKeys
          zone={shownZone ? t('withinLimits') : undefined}
          bars={mode === 'pressure' ? series : undefined}
          band={band && { unit: band.unit, low: config.band === 'low' }}
        />
      )}
    </>
  );
}
