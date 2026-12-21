'use client';

import { useOptions } from '@/components/options-provider';
import { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceLine } from 'recharts';
import { useTranslations, useLocale } from 'next-intl';
import { useSeriesLabel } from './useSeriesLabel';
import { useMetricManager } from '@/hooks/useMetricManager';
import type { Metric, HealthEvent } from '@/types/metrics';
import { StatsSummary } from '@/components/dashboard/StatsSummary';
import { ExportButtons } from '@/components/health-history/ExportButtons';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartConfig } from '@/components/ui/chart';
import { ChartSkeleton } from './ChartSkeleton';
import { ChartHeader } from './ChartHeader';
import { ChartTooltipBody } from './ChartTooltipBody';
import { PointBar } from './PointBar';
import { ValueList } from './ValueList';
import { DenseDots, XAxisTick, levelColor, renderDot, type DotProps } from './chart-parts';
import { EventStrip, PLOT_LEFT, PLOT_RIGHT } from './EventStrip';
import { useChartData } from './useChartData';
import { axisTicks, dateTicks, eventColor, groupByDay, isDenseChart, labelledLimits, movingAverage, TREND_DAYS } from '@/lib/chart-utils';
import { useIsMobile } from '@/hooks/useMediaQuery';
import type { ChartPoint, MetricChartConfig } from './chart-types';
import { Badge } from '@/components/ui/badge';

export type { ChartSeries, MetricChartConfig } from './chart-types';

// La opción de las líneas de eventos se recuerda en el dispositivo, para todas las gráficas.
const EVENT_LINES_KEY = 'vitalai-event-lines';
// Los tipos de evento que se han quitado de las gráficas, también en el dispositivo.
const HIDDEN_TYPES_KEY = 'vitalai-hidden-event-types';
const readHiddenTypes = (): string[] => {
  try {
    const stored: unknown = JSON.parse((typeof window !== 'undefined' && localStorage.getItem(HIDDEN_TYPES_KEY)) || '[]');
    return Array.isArray(stored) ? stored.filter((type): type is string => typeof type === 'string') : [];
  } catch {
    return [];
  }
};
const readEventLines = () => typeof window !== 'undefined' && localStorage.getItem(EVENT_LINES_KEY) === '1';

const LOSS_LINES = [{ key: 'lossWarning', level: 'warning' }, { key: 'lossDanger', level: 'danger' }] as const;

interface MetricChartProps {
  config: MetricChartConfig;
  data: Metric[];
  events?: HealthEvent[];
}

/** Gráfica de una medida con sus filtros, estadísticas y la lista de valores. */
export function MetricChart({ config, data: initialData, events = [] }: MetricChartProps) {
  const tCharts = useTranslations('Charts');
  const seriesLabel = useSeriesLabel();
  const locale = useLocale();
  const { renderContext, renderLocation } = useMetricManager();

  const { series } = config;
  const byContext = config.filterBy === 'context';
  const renderFilterValue = byContext ? renderContext : renderLocation;

  const {
    filters, loading, isEmpty, yDomain, finalData, chartEvents,
    combinedData, referenceLines, weightRule,
  } = useChartData(config, initialData, events);

  // Los tipos que hay en el periodo; los quitados no se dibujan ni salen en la leyenda.
  const [hiddenTypes, setHiddenTypes] = useState(readHiddenTypes);
  const allTypes = Array.from(new Set(chartEvents.map(e => e.type)));
  const shownEvents = useMemo(() => chartEvents.filter(e => !hiddenTypes.includes(e.type)), [chartEvents, hiddenTypes]);
  const eventTypes = Array.from(new Set(shownEvents.map(e => e.type)));
  const setTypeShown = (type: string, shown: boolean) => {
    const next = shown ? hiddenTypes.filter(h => h !== type) : [...hiddenTypes, type];
    setHiddenTypes(next);
    localStorage.setItem(HIDDEN_TYPES_KEY, JSON.stringify(next));
  };
  const isMobile = useIsMobile();
  const dense = isDenseChart(combinedData.length, isMobile);
  // Con muchos registros, la línea es la media de esos días y cada medición, un punto suelto.
  const plotData = useMemo(() => {
    if (!dense) return combinedData;
    const averages = series.map(s =>
      movingAverage(combinedData.map(p => ({ timestamp: p.timestamp, value: p[s.key] as number | null })), TREND_DAYS),
    );
    return combinedData.map((point, i) => ({
      ...point,
      ...Object.fromEntries(series.map((s, j) => [`${s.key}_trend`, averages[j][i]])),
    }));
  }, [combinedData, series, dense]);
  // Días señalados en la franja. Sus líneas se dibujan siempre; las demás, solo con la opción activada.
  const [activeDays, setActiveDays] = useState<string[]>([]);
  const [showLines, setShowLines] = useState(readEventLines);
  // Móvil: hueco de la leyenda donde se pinta el registro señalado.
  const [pointBar, setPointBar] = useState<HTMLDivElement | null>(null);
  const toggleLines = (checked: boolean) => {
    setShowLines(checked);
    localStorage.setItem(EVENT_LINES_KEY, checked ? '1' : '0');
  };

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
    () => Object.fromEntries(series.map(s => [s.key, { label: seriesLabel(s), color: s.color }])) as ChartConfig,
    [series, seriesLabel],
  );

  const options = useOptions();
  const getEventLabel = (type?: string) => options.label('event', type);

  // Escala regular a la izquierda y valores de los límites a la derecha (con datos).
  const [yMin, yMax] = yDomain;
  const numericDomain = typeof yMin === 'number' && typeof yMax === 'number';
  const yTicks = numericDomain ? axisTicks(yMin, yMax) : undefined;
  const labelled = numericDomain ? labelledLimits(yMin, yMax, referenceLines).map(l => l.y) : [];

  const dates = combinedData.length
    ? dateTicks(combinedData[0].timestamp, combinedData[combinedData.length - 1].timestamp, isMobile ? 4 : 7)
    : null;

  // La regla de pérdida en palabras, con los valores configurados.
  const lossRules = weightRule
    ? [
        weightRule.warningPct !== null && tCharts('lossWarning', { direction: weightRule.direction, pct: weightRule.warningPct }),
        weightRule.dangerPct !== null && tCharts('lossDanger', { direction: weightRule.direction, pct: weightRule.dangerPct }),
      ].filter(Boolean)
    : [];
  const lossNote = weightRule && lossRules.length > 0
    ? `${lossRules.join(' · ')} ${tCharts('lossReference', { mode: weightRule.days === null ? 'previous' : weightRule.direction, days: weightRule.days ?? 0 })}`
    : '';

  if (loading && isEmpty) return <ChartSkeleton />;

  return (
    <div className="space-y-6">
      <Card className="w-full relative overflow-hidden border-border shadow-sm rounded-3xl animate-in fade-in duration-200 bg-card">
        <ChartHeader
          byContext={byContext}
          renderFilterValue={renderFilterValue}
          filters={filters}
          options={
            shownEvents.length > 0
              ? [{ key: 'eventLines', label: tCharts('eventLines'), checked: showLines, onChange: toggleLines }]
              : []
          }
          eventTypes={allTypes.map(type => ({
            type,
            label: getEventLabel(type),
            color: eventColor(type),
            shown: !hiddenTypes.includes(type),
            onChange: shown => setTypeShown(type, shown),
          }))}
        />

        <CardContent>
          {finalData.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-muted-foreground animate-in fade-in duration-200">
              <div className="p-4 bg-muted rounded-md mb-3 opacity-20">{config.icon}</div>
              <p className="font-medium text-sm text-muted-foreground">{tCharts('noData')}</p>
            </div>
          ) : (
            <div className={`flex flex-col gap-4 ${loading ? 'opacity-50' : 'opacity-100'} transition-opacity duration-300`}>
              {/* Leyenda de eventos. En móvil, la barra del registro señalado ocupa este sitio, y la
                  altura se reserva aunque no haya eventos para que la gráfica no salte. */}
              <div className={isMobile ? 'relative min-h-12' : eventTypes.length > 0 ? '' : 'hidden'}>
                <div className="flex flex-wrap gap-x-3 gap-y-1 px-2">
                  {eventTypes.map(type => (
                    <div key={type} className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-[2px]" style={{ backgroundColor: eventColor(type) }} />
                      <span className="text-[10px] uppercase font-bold text-muted-foreground">{getEventLabel(type)}</span>
                    </div>
                  ))}
                </div>
                {isMobile && <div ref={setPointBar} className="pointer-events-none absolute inset-x-0 top-0 z-20 h-full" />}
              </div>

              <div className="flex-1 min-w-0">
                {shownEvents.length > 0 && combinedData.length > 0 && (
                  <EventStrip
                    events={shownEvents}
                    start={combinedData[0].timestamp}
                    end={combinedData[combinedData.length - 1].timestamp}
                    activeDays={activeDays}
                    onActiveChange={setActiveDays}
                    getEventLabel={getEventLabel}
                  />
                )}
                <ChartContainer config={chartConfig} className="w-full h-[400px]">
                  <LineChart title={tCharts('chartLabel', { name: series.map(s => seriesLabel(s)).join(' / ') })} data={plotData} margin={{ top: 10, right: PLOT_RIGHT, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} vertical={false} stroke="var(--muted-foreground)" />
                    <XAxis
                      dataKey="timestamp"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      ticks={dates?.ticks}
                      // Los meses llevan el año en una segunda línea.
                      height={dates?.unit === 'month' ? 42 : 30}
                      tick={({ x, y, payload }) => (
                        <XAxisTick x={Number(x)} y={Number(y)} payload={payload} locale={locale} unit={dates?.unit ?? 'day'} first={payload.value === dates?.ticks[0]} />
                      )}
                      interval={0}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis width={PLOT_LEFT} domain={yDomain} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} ticks={yTicks} interval={0} axisLine={false} tickLine={false} />
                    <ChartTooltip
                      portal={isMobile ? pointBar : undefined}
                      wrapperStyle={isMobile ? { width: '100%' } : undefined}
                      // Con un evento señalado no se muestra además el cuadro de un registro.
                      cursor={{ stroke: 'var(--border)', strokeWidth: 2 }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length || activeDays.length > 0) return null;
                        const point = payload[0].payload as ChartPoint;
                        const details = {
                          point,
                          series,
                          unit: config.unit,
                          filterLabel: (byContext ? point.measurementContext : point.weightLocation) ?? undefined,
                          renderFilterValue,
                        };
                        return isMobile ? <PointBar {...details} /> : <ChartTooltipBody {...details} byContext={byContext} />;
                      }}
                    />

                    {dense && series.map(s => (
                      <Line
                        key={`trend-${s.key}`}
                        type="linear"
                        dataKey={`${s.key}_trend`}
                        className="trend-line"
                        stroke={s.color}
                        strokeWidth={2.5}
                        dot={false}
                        activeDot={false}
                        isAnimationActive={false}
                      />
                    ))}

                    {/* Peso: por debajo de estas líneas, aviso o alerta por pérdida. */}
                    {weightRule && LOSS_LINES.map(({ key, level }) => (
                      <Line
                        key={key}
                        type="linear"
                        dataKey={key}
                        className="loss-line"
                        stroke={levelColor(level)}
                        strokeDasharray="6 4"
                        strokeWidth={1.5}
                        dot={false}
                        activeDot={false}
                        isAnimationActive={false}
                        // Un registro sin peso anterior no tiene límite: que no corte la línea.
                        connectNulls
                        // El número de la línea, a la derecha de su final.
                        label={({ x, y, value, index }) => index === plotData.findLastIndex(p => p[key] != null) && value != null
                          ? <text key={key} x={Number(x) + 5} y={Number(y) + 3} fontSize={10} fontWeight={700} fill={levelColor(level)}>{Number(value).toFixed(1)}</text>
                          : <g key={`${key}-${index}`} />}
                      />
                    ))}

                    {series.map(s => (
                      <Line
                        key={s.key}
                        // Recta de una medición a la siguiente: una curva inventaría valores.
                        type="linear"
                        dataKey={s.key}
                        // Sin trazo entre mediciones cuando ya está la línea de tendencia.
                        stroke={dense ? 'transparent' : s.color}
                        strokeWidth={3}
                        // Con muchos registros, los puntos los dibuja DenseDots de una vez.
                        dot={dense ? false : (props: DotProps) => renderDot(props, s.key, s.color, false, false)}
                        activeDot={(props: DotProps) => renderDot(props, s.key, s.color, true, dense)}
                        isAnimationActive={false}
                      />
                    ))}
                    {dense && series.map(s => <DenseDots key={`dots-${s.key}`} data={plotData} seriesKey={s.key} color={s.color} />)}

                    {referenceLines.map(({ y, level }) => (
                      <ReferenceLine
                        key={`th-${y}`}
                        y={y}
                        stroke={levelColor(level)}
                        strokeDasharray="6 4"
                        strokeOpacity={0.3}
                        ifOverflow="hidden"
                        label={labelled.includes(y)
                          ? { value: y, position: 'right', fontSize: 10, fontWeight: 700, fill: levelColor(level), className: `limit-label limit-${level}` }
                          : undefined}
                      />
                    ))}

                    {groupByDay(shownEvents)
                      .filter(group => showLines || activeDays.includes(group.day))
                      .flatMap(({ day, timestamp, events: dayEvents }) =>
                        // Varios el mismo día: una sola línea con los trazos alternando sus colores.
                        dayEvents.map((event, i) => (
                          <ReferenceLine
                            key={event.id}
                            x={timestamp}
                            stroke={eventColor(event.type)}
                            strokeDasharray={dayEvents.length > 1 ? `4 ${4 * (dayEvents.length - 1)}` : '3 3'}
                            strokeDashoffset={-4 * i}
                            strokeWidth={activeDays.includes(day) ? 1.5 : 1}
                            opacity={activeDays.includes(day) ? 1 : 0.55}
                          />
                        )),
                      )}
                  </LineChart>
                </ChartContainer>
                {weightRule && lossNote && (
                  <p className="mt-2 text-center text-xs text-muted-foreground">{lossNote}</p>
                )}
                {dense && (
                  <p className="mt-2 text-center text-xs text-muted-foreground">{tCharts('trendNote', { days: TREND_DAYS })}</p>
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
                  label={seriesLabel(s)}
                  data={finalData.map(s.getValue).filter((v): v is number => v !== null && v > 0)}
                  colorClass={s.stats?.colorClass ?? 'text-muted-foreground'}
                  bgClass={s.stats?.bgClass ?? 'bg-muted/50'}
                  unit={series.length > 1 ? undefined : config.unit}
                  showAvg={config.showAvg}
                  avgDecimals={config.avgDecimals}
                  legendDotColor={s.color}
                />
              ))}
            </div>
          </CardFooter>
        )}
      </Card>

      {/* Queda debajo de la gráfica: el navegador no la dibuja hasta que se acerca a la pantalla. */}
      {finalData.length > 0 && (
        <div className="overflow-clip rounded-xl border border-border bg-card shadow-sm animate-in fade-in duration-200 [content-visibility:auto] [contain-intrinsic-size:auto_600px]">
          {/* Como en Registros: cuántos hay y descargar lo que se ve. */}
          <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/30 p-4">
            <Badge tone="primary">{finalData.length}</Badge>
            <span className="text-xs text-muted-foreground">{config.unit}</span>
            <ExportButtons metrics={exportData} events={[]} fileName={config.exportName} backupName={config.exportName} className="w-full sm:ml-auto sm:w-auto" />
          </div>
          <ValueList config={config} data={finalData} />
        </div>
      )}
    </div>
  );
}
