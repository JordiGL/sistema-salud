'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { metricApi } from '@/lib/api';
import { fitDomain, inTimeOfDay } from '@/lib/chart-utils';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import type { HealthEvent, Metric } from '@/types/metrics';
import { hasVariedHours } from '@/lib/chart-buckets';
import { chartPoints, limitLines, limitZone, weightLoss, withSegments, zeroCounts } from './chart-data';
import type { DateRange, MetricChartConfig, TimeOfDay } from './chart-types';

const RANGE_DAYS: Record<Exclude<DateRange, 'all'>, number> = { '7d': 7, '15d': 15, '30d': 30 };

// Cada gráfica recuerda en el dispositivo el último periodo elegido en ella.
const rangeKey = (chart: string) => `vitalai-chart-range:${chart}`;
function readRange(chart: string): DateRange {
  const stored = typeof window !== 'undefined' ? localStorage.getItem(rangeKey(chart)) : null;
  return stored && Object.hasOwn(RANGE_DAYS, stored) ? (stored as DateRange) : 'all';
}

/** Filtros de la gráfica y los datos ya preparados para dibujarla. */
export function useChartData(config: MetricChartConfig, initialData: Metric[], events: HealthEvent[]) {
  const t = useTranslations();
  // Los estados ya los calcula el contexto para la tabla: se reutilizan.
  const { thresholds, statuses } = useThresholds();
  const { series, filterBy, form, joinWithinHours } = config;
  const primary = series[0];

  const [dateRange, setRange] = useState<DateRange>(() => readRange(config.exportName));
  const setDateRange = (range: DateRange) => {
    localStorage.setItem(rangeKey(config.exportName), range);
    setRange(range);
  };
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
    () =>
      Array.from(
        new Set(
          initialData
            .map((m): string | undefined => (filterBy === 'context' ? m.measurementContext : m.weightLocation))
            .filter((v): v is string => !!v),
        ),
      ),
    [initialData, filterBy],
  );

  // Registros que tienen la métrica, filtrados por franja horaria y ordenados por fecha.
  const measured = useMemo(() => chartData.filter(d => primary.getValue(d) !== null), [chartData, primary]);
  const finalData = useMemo(() => {
    return measured
      .filter(d => inTimeOfDay(d.createdAt, timeOfDay))
      .map(d => ({ ...d, timestamp: new Date(d.createdAt).getTime() }))
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [measured, timeOfDay]);
  // Se mira antes del momento del día: con «Mañana» no debe desaparecer el botón.
  const canSeeHours = useMemo(
    () => config.byHour === true && hasVariedHours(measured.map(d => ({ timestamp: Date.parse(d.createdAt) }))),
    [config.byHour, measured],
  );

  const filteredEvents = useMemo(() => {
    if (dateRange === 'all') return events;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - RANGE_DAYS[dateRange]);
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

  // Peso: la regla de pérdida, registro a registro, para dibujarla (solo en su gráfica).
  const loss = useMemo(() => weightLoss(series, thresholds, initialData), [series, thresholds, initialData]);
  const combinedData = useMemo(
    () => withSegments(chartPoints(finalData, series, statuses, loss?.limits), { form, joinWithinHours }),
    [finalData, series, statuses, loss, form, joinWithinHours],
  );
  const referenceLines = useMemo(() => limitLines(series, thresholds), [series, thresholds]);
  const zone = useMemo(() => (form === 'points' || form === 'lab' ? limitZone(series, thresholds) : null), [form, series, thresholds]);

  // Eje Y calculado con todos los datos para que no salte al filtrar.
  const yDomain = useMemo(() => {
    const zero = zeroCounts(series);
    const values = initialData.flatMap(m => series.map(s => s.getValue(m))).filter((v): v is number => v !== null && (v > 0 || zero));
    // Las líneas de pérdida de peso tienen que verse enteras.
    for (const { warning, danger } of loss?.limits.values() ?? []) values.push(...[warning, danger].filter(v => v !== null));
    return fitDomain(values, referenceLines.map(l => l.y), config.yScale);
  }, [config.yScale, initialData, series, referenceLines, loss]);

  return {
    filters: { dateRange, setDateRange, filterValue, setFilterValue, timeOfDay, setTimeOfDay, filterOptions },
    loading,
    isEmpty: chartData.length === 0,
    yDomain,
    finalData,
    chartEvents,
    combinedData,
    referenceLines,
    zone,
    canSeeHours,
    weightRule: loss?.rule ?? null,
  };
}
