'use client';

import { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceLine } from 'recharts';
import { useTranslations, useLocale } from 'next-intl';
import { useMetricManager } from '@/hooks/useMetricManager';
import type { Metric, HealthEvent } from '@/types/metrics';
import { StatsSummary } from '@/components/dashboard/StatsSummary';
import { HistoryTableView } from '@/components/health-history/HistoryTableView';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartConfig } from '@/components/ui/chart';
import { ChartSkeleton } from './ChartSkeleton';
import { ChartHeader } from './ChartHeader';
import { ChartTooltipBody } from './ChartTooltipBody';
import { XAxisTick, renderDot, type DotProps } from './chart-parts';
import { useChartData } from './useChartData';
import { MAX_CHART_POINTS, eventColor, isDenseChart } from '@/lib/chart-utils';
import { useIsMobile } from '@/hooks/useMediaQuery';
import type { ChartPoint, MetricChartConfig } from './chart-types';

export type { ChartSeries, MetricChartConfig } from './chart-types';

interface MetricChartProps {
  config: MetricChartConfig;
  data: Metric[];
  events?: HealthEvent[];
}

/** Gráfica de una medida con sus filtros, estadísticas y la tabla de registros. */
export function MetricChart({ config, data: initialData, events = [] }: MetricChartProps) {
  const t = useTranslations();
  const tCharts = useTranslations('Charts');
  const locale = useLocale();
  const { renderContext, renderLocation } = useMetricManager();

  const { series } = config;
  const byContext = config.filterBy === 'context';
  const renderFilterValue = byContext ? renderContext : renderLocation;

  const {
    filters, loading, isEmpty, yDomain, finalData, chartEvents,
    combinedData, aggregated, referenceLines,
  } = useChartData(config, initialData, events);

  const eventTypes = Array.from(new Set(chartEvents.map(e => e.type)));
  const isMobile = useIsMobile();
  // Cuenta solo los registros: los eventos se marcan siempre.
  const dense = isDenseChart(combinedData.filter(p => !p.isEvent).length, isMobile);

  // Se exporta lo que se ve, sin el campo interno `timestamp` de la gráfica.
  const exportData = useMemo(
    () => finalData.map(point => {
      const metric: Partial<typeof point> = { ...point };
      delete metric.timestamp;
      return metric as Metric;
    }),
    [finalData],
  );

  const chartConfig = useMemo(
    () => Object.fromEntries(series.map(s => [s.key, { label: tCharts(s.labelKey), color: s.color }])) as ChartConfig,
    [series, tCharts],
  );

  const getEventLabel = (type?: string) => {
    if (!type) return '';
    try { return t(`HealthEvents.types.${type}`); } catch { return type; }
  };

  if (loading && isEmpty) return <ChartSkeleton />;

  return (
    <div className="space-y-6">
      <Card className="w-full relative overflow-hidden border-border shadow-sm rounded-3xl animate-in fade-in duration-500 bg-card">
        <ChartHeader
          exportData={exportData}
          exportName={config.exportName}
          byContext={byContext}
          renderFilterValue={renderFilterValue}
          filters={filters}
        />

        <CardContent>
          {finalData.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-muted-foreground animate-in fade-in duration-500">
              <div className="p-4 bg-muted rounded-full mb-3 opacity-20">{config.icon}</div>
              <p className="font-medium text-sm text-muted-foreground">{tCharts('noData')}</p>
            </div>
          ) : (
            <div className={`flex flex-col gap-4 ${loading ? 'opacity-50' : 'opacity-100'} transition-opacity duration-300`}>
              {chartEvents.length > 0 && (
                <div className="flex flex-wrap gap-x-3 gap-y-1 px-2">
                  {eventTypes.map(type => (
                    <div key={type} className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: eventColor(type) }} />
                      <span className="text-[10px] uppercase font-bold text-muted-foreground">{getEventLabel(type)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex-1 min-w-0">
                <ChartContainer config={chartConfig} className="w-full h-[400px]">
                  <LineChart data={combinedData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} vertical={false} stroke="var(--muted-foreground)" />
                    <XAxis
                      dataKey="timestamp"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      tick={({ x, y, payload }) => (
                        <XAxisTick x={Number(x)} y={Number(y)} payload={payload} locale={locale} hideTime={combinedData.length > 30} />
                      )}
                      interval="preserveStartEnd"
                      minTickGap={50}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis domain={yDomain} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} tickCount={6} />
                    <ChartTooltip
                      cursor={{ stroke: 'var(--border)', strokeWidth: 2 }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const point = payload[0].payload as ChartPoint;
                        return (
                          <ChartTooltipBody
                            point={point}
                            series={series}
                            unit={config.unit}
                            byContext={byContext}
                            filterLabel={(byContext ? point.measurementContext : point.weightLocation) ?? undefined}
                            renderFilterValue={renderFilterValue}
                            getEventLabel={getEventLabel}
                          />
                        );
                      }}
                    />

                    {series.map(s => (
                      <Line
                        key={s.key}
                        type="monotone"
                        dataKey={s.key}
                        stroke={s.color}
                        strokeWidth={dense ? 1.5 : 3}
                        dot={(props: DotProps) => renderDot(props, s.color, false, dense)}
                        activeDot={(props: DotProps) => renderDot(props, s.color, true)}
                      />
                    ))}

                    {referenceLines.map(({ y, level }) => (
                      <ReferenceLine
                        key={`th-${y}`}
                        y={y}
                        stroke={level === 'danger' ? 'var(--metric-alert)' : 'var(--metric-warning)'}
                        strokeDasharray="6 4"
                        strokeOpacity={0.6}
                        ifOverflow="hidden"
                      />
                    ))}

                    {chartEvents.map(event => (
                      <ReferenceLine
                        key={event.id}
                        x={new Date(event.date).getTime()}
                        stroke={eventColor(event.type)}
                        strokeDasharray="3 3"
                        opacity={dense ? 0.45 : 0.6}
                        strokeWidth={dense ? 1 : 1.5}
                      />
                    ))}
                  </LineChart>
                </ChartContainer>
                {aggregated && (
                  <p className="mt-2 text-center text-xs text-muted-foreground">{tCharts('weeklyNote', { max: MAX_CHART_POINTS })}</p>
                )}
              </div>
            </div>
          )}
        </CardContent>

        {/* --- ESTADÍSTICAS --- */}
        {finalData.length > 0 && (
          <CardFooter className="pt-6 border-t border-border block">
            <div className={`w-full grid grid-cols-1 gap-8 ${series.length > 1 ? 'md:grid-cols-2' : ''}`}>
              {series.map(s => (
                <StatsSummary
                  key={s.key}
                  label={tCharts(s.labelKey)}
                  data={finalData.map(s.getValue).filter((v): v is number => v !== null && v > 0)}
                  colorClass={s.stats?.colorClass ?? 'text-muted-foreground'}
                  bgClass={s.stats?.bgClass ?? 'bg-muted/50'}
                  unit={series.length > 1 ? undefined : config.unit}
                  showAvg={config.showAvg}
                  showLast={config.showLast}
                  avgDecimals={config.avgDecimals}
                  legendDotColor={s.color}
                />
              ))}
            </div>
          </CardFooter>
        )}
      </Card>

      <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 delay-100">
        <HistoryTableView
          data={finalData}
          readOnly
          onRefresh={() => { }}
          visibleColumns={config.tableColumns}
        />
      </div>
    </div>
  );
}
