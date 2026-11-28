'use client';

import { useState, useEffect, useMemo, type ReactNode } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceLine } from 'recharts';
import { FileSpreadsheet, FileCode } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { toast } from 'sonner';
import { metricApi } from '@/lib/api';
import { useMetricManager } from '@/hooks/useMetricManager';
import { Metric, HealthEvent, MetricsFilters } from '@/types/metrics';
import { StatsSummary } from '@/components/dashboard/StatsSummary';
import { downloadCSV, downloadXML } from '@/lib/export-utils';
import { HistoryTableView } from '@/components/health-history/HistoryTableView';
import { ChartSkeleton } from './ChartSkeleton';
import { interpolate } from '@/lib/chart-utils';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import type { RangeMetric } from '@/types/thresholds';

import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartConfig } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';

// --- CONFIGURACIÓN ---

type DateRange = NonNullable<MetricsFilters['range']>;
type TimeOfDay = '24h' | 'am' | 'pm';

export interface ChartSeries {
  /** Clave del punto en la gráfica (p. ej. "pulse" o "systolic_graph"). */
  key: string;
  /** Lee el valor numérico de un registro; null si el registro no tiene este dato. */
  getValue: (m: Metric) => number | null;
  /** Umbral con el que se dibujan las líneas de referencia. */
  thresholdKey?: RangeMetric;
  /** Clave de traducción dentro de "Charts". */
  labelKey: string;
  color: string;
  stats?: { colorClass?: string; bgClass?: string };
}

export interface MetricChartConfig {
  /** Nombre base de los ficheros exportados. */
  exportName: string;
  icon: ReactNode;
  unit: string;
  series: ChartSeries[];
  /** Filtro de la cabecera: por contexto de medición o por lugar (peso). */
  filterBy: 'context' | 'location';
  /** Rango fijo del eje Y, o una función que lo calcula a partir de todos los valores. */
  yDomain: [number, number] | ((values: number[]) => [number | string, number | string]);
  showAvg?: boolean;
  tableColumns: string[];
}

type ChartPoint = Partial<Metric> & Partial<HealthEvent> & {
  timestamp: number;
  isEvent: boolean;
  [seriesKey: string]: unknown;
};

interface MetricChartProps {
  config: MetricChartConfig;
  data: Metric[];
  events?: HealthEvent[];
}

const TAB_TRIGGER =
  'text-[11px] h-7 rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm';

// --- PIEZAS COMPARTIDAS ---

interface XAxisTickProps {
  x?: number;
  y?: number;
  payload?: { value: number };
  hideTime: boolean;
  locale: string;
}

function XAxisTick({ x, y, payload, hideTime, locale }: XAxisTickProps) {
  if (!payload) return null;
  const date = new Date(payload.value);
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={18} textAnchor="middle" fill="#6b7280" fontSize={10} fontFamily="sans-serif">
        <tspan x="0" dy="0">{date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })}</tspan>
        {!hideTime && (
          <tspan x="0" dy="14">{date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</tspan>
        )}
      </text>
    </g>
  );
}

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: ChartPoint;
}

function renderDot({ cx = 0, cy = 0, payload }: DotProps, color: string, active: boolean) {
  if (!payload) return <g />;
  const key = `${active ? 'active' : 'dot'}-${payload.isEvent ? 'ev' : 'reg'}-${payload.id}-${color}`;
  if (payload.isEvent) {
    const size = active ? 10 : 6;
    return (
      <rect
        key={key}
        x={cx - size / 2}
        y={cy - size / 2}
        width={size}
        height={size}
        fill="var(--chart-event)"
        {...(active ? { stroke: '#fff', strokeWidth: 2 } : {})}
      />
    );
  }
  return <circle key={key} cx={cx} cy={cy} r={active ? 6 : 4} fill={color} stroke="#fff" strokeWidth={2} />;
}

// --- COMPONENTE ---

export function MetricChart({ config, data: initialData, events = [] }: MetricChartProps) {
  const t = useTranslations();
  const tCharts = useTranslations('Charts');
  const tFilter = useTranslations('Filters');
  const locale = useLocale();
  const { renderContext, renderLocation } = useMetricManager();
  const { thresholds } = useThresholds();

  const { series, filterBy } = config;
  const primary = series[0];
  const byContext = filterBy === 'context';
  const renderFilterValue = byContext ? renderContext : renderLocation;
  const getFilterValue = (m: Partial<Metric>): string | undefined =>
    (byContext ? m.measurementContext : m.weightLocation) ?? undefined;

  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [filterValue, setFilterValue] = useState<string>('all');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('24h');

  // Con los filtros por defecto se usan los datos del Dashboard; si no, se piden a la API.
  const isFiltered = dateRange !== 'all' || filterValue !== 'all';
  const filterKey = `${dateRange}|${filterValue}`;
  const defaultData = useMemo(() => [...initialData].reverse(), [initialData]);
  // Último resultado recibido de la API, con los filtros con los que se pidió.
  const [fetched, setFetched] = useState<{ key: string; data: Metric[] } | null>(null);

  useEffect(() => {
    if (!isFiltered) return;

    let cancelled = false;
    metricApi
      .getAll({ range: dateRange, [filterBy]: filterValue })
      .then(newData => { if (!cancelled) setFetched({ key: filterKey, data: newData.reverse() }); })
      .catch(error => {
        console.error('Error al filtrar:', error);
        if (!cancelled) {
          toast.error(t('Toast.loadError'));
          setFetched({ key: filterKey, data: [] });
        }
      });

    return () => { cancelled = true; };
  }, [isFiltered, filterKey, dateRange, filterValue, filterBy, t]);

  // Mientras llegan los datos filtrados se siguen mostrando los anteriores (semitransparentes).
  const loading = isFiltered && fetched?.key !== filterKey;
  const chartData = !isFiltered ? defaultData : fetched?.data ?? defaultData;

  const filterOptions = useMemo(
    () => Array.from(new Set(initialData.map(getFilterValue).filter((v): v is string => !!v))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [initialData, filterBy],
  );

  // Rango del eje Y calculado con todos los datos para que no salte al filtrar.
  const yDomain = useMemo(() => {
    if (Array.isArray(config.yDomain)) return config.yDomain;
    const values = initialData.map(primary.getValue).filter((v): v is number => v !== null);
    return config.yDomain(values);
  }, [config, initialData, primary]);

  // Registros que tienen la métrica, filtrados por franja horaria y ordenados por fecha.
  const finalData = useMemo(() => {
    return chartData
      .filter(d => primary.getValue(d) !== null)
      .filter(d => {
        if (timeOfDay === '24h') return true;
        const hour = new Date(d.createdAt).getHours();
        return timeOfDay === 'am' ? hour < 12 : hour >= 12;
      })
      .map(d => ({ ...d, timestamp: new Date(d.createdAt).getTime() }))
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [chartData, timeOfDay, primary]);

  const filteredEvents = useMemo(() => {
    if (dateRange === 'all') return events;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - (dateRange === '7d' ? 7 : 30));
    return events.filter(e => new Date(e.date) >= cutoff);
  }, [events, dateRange]);

  // En la gráfica solo se dibujan los eventos entre el primer y el último registro.
  const chartEvents = useMemo(() => {
    if (finalData.length === 0) return filteredEvents;
    const start = finalData[0].timestamp;
    const end = finalData[finalData.length - 1].timestamp;
    return filteredEvents.filter(e => {
      const time = new Date(e.date).getTime();
      return time >= start && time <= end;
    });
  }, [filteredEvents, finalData]);

  // Métricas y eventos en un solo array; los eventos se colocan sobre la línea.
  const combinedData = useMemo(() => {
    if (finalData.length === 0) return [];

    const seriesPoints = series.map(s =>
      finalData.map(d => ({ timestamp: d.timestamp, value: s.getValue(d) ?? 0 })),
    );

    const points: ChartPoint[] = finalData.map(m => {
      const point: ChartPoint = { ...m, isEvent: false };
      series.forEach(s => { point[s.key] = s.getValue(m); });
      return point;
    });

    chartEvents.forEach(event => {
      const timestamp = new Date(event.date).getTime();
      const point: ChartPoint = { ...event, timestamp, isEvent: true, createdAt: event.date };
      series.forEach((s, i) => { point[s.key] = interpolate(seriesPoints[i], timestamp); });
      points.push(point);
    });

    return points.sort((a, b) => a.timestamp - b.timestamp);
  }, [finalData, chartEvents, series]);

  // Líneas de referencia: límites de aviso y alerta de cada serie (sin repetir valores).
  const referenceLines = useMemo(() => {
    const lines = new Map<number, 'warning' | 'danger'>();
    for (const s of series) {
      if (!s.thresholdKey) continue;
      const { warning, danger } = thresholds[s.thresholdKey];
      for (const v of [warning.min, warning.max]) if (v !== null && !lines.has(v)) lines.set(v, 'warning');
      for (const v of [danger.min, danger.max]) if (v !== null) lines.set(v, 'danger');
    }
    return [...lines.entries()].map(([y, level]) => ({ y, level }));
  }, [series, thresholds]);

  const uniqueEventTypes = useMemo(() => Array.from(new Set(chartEvents.map(e => e.type))), [chartEvents]);

  const tableData = useMemo(() => [...finalData, ...filteredEvents], [finalData, filteredEvents]);

  const chartConfig = useMemo(
    () => Object.fromEntries(series.map(s => [s.key, { label: tCharts(s.labelKey), color: s.color }])) as ChartConfig,
    [series, tCharts],
  );

  const getEventLabel = (type?: string) => {
    if (!type) return '';
    try { return t(`HealthEvents.types.${type}`); } catch { return type; }
  };

  if (loading && chartData.length === 0) return <ChartSkeleton />;

  return (
    <div className="space-y-6">
      <Card className="w-full relative overflow-hidden border-border shadow-sm rounded-3xl animate-in fade-in duration-500 bg-card">
        {/* --- CABECERA: EXPORTAR Y FILTROS --- */}
        <CardHeader className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-6">
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadCSV(finalData, config.exportName, t, locale)}
              className="gap-1.5 text-xs font-bold text-muted-foreground bg-card border-border hover:bg-muted hover:text-foreground"
            >
              <FileSpreadsheet size={14} /> <span>CSV</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadXML(finalData, config.exportName, t, locale)}
              className="gap-1.5 text-xs font-bold text-muted-foreground bg-card border-border hover:bg-muted hover:text-foreground"
            >
              <FileCode size={14} /> <span>XML</span>
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center overflow-x-auto pb-1 sm:pb-0">
            <Tabs value={dateRange} onValueChange={v => setDateRange(v as DateRange)} className="shrink-0">
              <TabsList className="bg-muted h-9 p-1 rounded-xl">
                <TabsTrigger value="7d" className={TAB_TRIGGER}>{tFilter('7days')}</TabsTrigger>
                <TabsTrigger value="30d" className={TAB_TRIGGER}>{tFilter('30days')}</TabsTrigger>
                <TabsTrigger value="all" className={TAB_TRIGGER}>{tFilter('all')}</TabsTrigger>
              </TabsList>
            </Tabs>

            <Tabs value={timeOfDay} onValueChange={v => setTimeOfDay(v as TimeOfDay)} className="shrink-0">
              <TabsList className="bg-muted h-9 p-1 rounded-xl">
                <TabsTrigger value="24h" className={`${TAB_TRIGGER} uppercase`}>{tFilter('24h')}</TabsTrigger>
                <TabsTrigger value="am" className={`${TAB_TRIGGER} uppercase`}>{tFilter('am')}</TabsTrigger>
                <TabsTrigger value="pm" className={`${TAB_TRIGGER} uppercase`}>{tFilter('pm')}</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="hidden sm:block w-px h-6 bg-border mx-1"></div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider hidden md:inline">
                {tFilter(byContext ? 'contexts' : 'location')}
              </span>
              <Select value={filterValue} onValueChange={setFilterValue}>
                <SelectTrigger className="h-9 min-w-[100px] text-xs font-bold border-border bg-muted/40 hover:bg-muted focus:ring-slate-200">
                  <SelectValue placeholder={tFilter('allContexts')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{tFilter('allContexts')}</SelectItem>
                  {filterOptions.map(option => (
                    <SelectItem key={option} value={option}>{renderFilterValue(option)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        {/* --- GRÁFICA --- */}
        <CardContent>
          {finalData.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-muted-foreground animate-in fade-in duration-500">
              <div className="p-4 bg-muted rounded-full mb-3 opacity-20">{config.icon}</div>
              <p className="font-medium text-sm text-muted-foreground">{tCharts('noData')}</p>
            </div>
          ) : (
            <div className={`flex flex-col gap-4 ${loading ? 'opacity-50' : 'opacity-100'} transition-opacity duration-300`}>
              {uniqueEventTypes.length > 0 && (
                <div className="flex flex-wrap gap-3 px-2">
                  {uniqueEventTypes.map(type => (
                    <div key={type} className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[var(--chart-event)]" />
                      <span className="text-[10px] uppercase font-bold text-muted-foreground">{getEventLabel(type)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex-1 min-w-0">
                <ChartContainer config={chartConfig} className="w-full h-[400px]">
                  <LineChart data={combinedData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} stroke="#94a3b8" />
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
                    <YAxis
                      domain={yDomain}
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                      tickCount={6}
                    />
                    <ChartTooltip
                      cursor={{ stroke: 'var(--border)', strokeWidth: 2 }}
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const point = payload[0].payload as ChartPoint;
                        const date = new Date(point.timestamp);
                        const filterLabel = getFilterValue(point);

                        return (
                          <div className="w-[200px] rounded-2xl border border-border/10 shadow-xl bg-card/95 backdrop-blur-md p-3 text-foreground">
                            <div className="flex flex-col border-b border-border pb-2 mb-2">
                              <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">
                                {t('History.cols.date')}
                              </span>
                              <span className="text-xs font-bold text-foreground">
                                {date.toLocaleDateString(locale, { day: 'numeric', month: 'numeric', year: 'numeric' })}
                                <span className="mx-1 text-muted">|</span>
                                {date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })}
                              </span>
                            </div>

                            {point.isEvent ? (
                              <div className="space-y-1">
                                <span className="text-xs uppercase font-bold text-foreground">{getEventLabel(point.type)}</span>
                                {point.notes && <p className="text-[11px] text-muted-foreground italic leading-tight">“{point.notes}”</p>}
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2 w-full">
                                {series.map(s => (
                                  <div key={s.key} className="flex items-center justify-between w-full my-0.5">
                                    <span className="text-muted-foreground text-xs font-medium">{tCharts(s.labelKey)}</span>
                                    <span className="font-bold text-foreground text-sm">
                                      {String(point[s.key])}
                                      <span className="ml-1 font-normal text-[10px] text-muted-foreground uppercase">{config.unit}</span>
                                    </span>
                                  </div>
                                ))}
                                {filterLabel && (
                                  <div className="flex items-center justify-between w-full pt-1.5 border-t border-border">
                                    <span className="text-muted-foreground text-[10px] uppercase font-bold tracking-tight">
                                      {byContext ? t('History.cols.context') : tFilter('location')}
                                    </span>
                                    <span className="text-muted-foreground text-[11px] font-semibold italic">{renderFilterValue(filterLabel)}</span>
                                  </div>
                                )}
                                {point.notes && (
                                  <div className="pt-1.5 border-t border-border">
                                    <p className="text-[11px] text-muted-foreground italic leading-tight">“{point.notes}”</p>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }}
                    />

                    {series.map(s => (
                      <Line
                        key={s.key}
                        type="monotone"
                        dataKey={s.key}
                        stroke={s.color}
                        strokeWidth={3}
                        dot={(props: DotProps) => renderDot(props, s.color, false)}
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
                        stroke="var(--chart-event)"
                        strokeDasharray="3 3"
                        opacity={0.5}
                        strokeWidth={1.5}
                      />
                    ))}
                  </LineChart>
                </ChartContainer>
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
                  legendDotColor={s.color}
                />
              ))}
            </div>
          </CardFooter>
        )}
      </Card>

      <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 delay-100">
        <HistoryTableView
          data={tableData}
          isAdmin={false} // Solo lectura en la vista de gráfica
          onRefresh={() => { }}
          visibleColumns={config.tableColumns}
        />
      </div>
    </div>
  );
}
