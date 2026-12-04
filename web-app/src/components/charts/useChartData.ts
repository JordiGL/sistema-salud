'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { metricApi } from '@/lib/api';
import { MAX_CHART_POINTS, inTimeOfDay, weeklyAverages } from '@/lib/chart-utils';
import { computeStatuses, rangeStatus } from '@/lib/thresholds';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { ChartPoint, DateRange, MetricChartConfig, TimeOfDay } from './chart-types';

const RANGE_DAYS: Record<Exclude<DateRange, 'all'>, number> = { '7d': 7, '15d': 15, '30d': 30 };

/** Filtros de la gráfica y los datos ya preparados para dibujarla. */
export function useChartData(config: MetricChartConfig, initialData: Metric[], events: HealthEvent[]) {
  const t = useTranslations();
  const { thresholds } = useThresholds();
  const { series, filterBy } = config;
  const primary = series[0];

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
      .filter(d => inTimeOfDay(d.createdAt, timeOfDay))
      .map(d => ({ ...d, timestamp: new Date(d.createdAt).getTime() }))
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [chartData, timeOfDay, primary]);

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

  // Con muchos registros, una media por semana: la línea se lee mejor y se dibuja más rápido.
  const aggregated = finalData.length > MAX_CHART_POINTS;

  // Estado de cada registro, como en la tabla: calculado con todos, porque el peso y la
  // subida de CA125 dependen de los anteriores.
  const statuses = useMemo(() => computeStatuses(initialData, thresholds), [initialData, thresholds]);

  const combinedData = useMemo(() => {
    if (finalData.length === 0) return [];

    const points: ChartPoint[] = aggregated
      ? weeklyAverages(
          finalData.map(m => ({ timestamp: m.timestamp, values: series.map(s => s.getValue(m)) })),
        ).map(({ week, timestamp, values, count }) => {
          const point: ChartPoint = { id: `week-${week}`, timestamp, week, count };
          series.forEach((s, i) => {
            point[s.key] = values[i];
            // Una media solo se compara con los límites.
            if (s.thresholdKey) point[`${s.key}_status`] = rangeStatus(values[i], thresholds[s.thresholdKey]);
          });
          return point;
        })
      : finalData.map(m => {
          const point: ChartPoint = { ...m };
          series.forEach(s => {
            const statusKey = s.statusKey ?? s.thresholdKey;
            point[s.key] = s.getValue(m);
            if (statusKey) point[`${s.key}_status`] = statuses.get(m.id)?.[statusKey];
          });
          return point;
        });

    return points.sort((a, b) => a.timestamp - b.timestamp);
  }, [finalData, series, aggregated, statuses, thresholds]);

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


  return {
    filters: { dateRange, setDateRange, filterValue, setFilterValue, timeOfDay, setTimeOfDay, filterOptions },
    loading,
    isEmpty: chartData.length === 0,
    yDomain,
    finalData,
    chartEvents,
    combinedData,
    aggregated,
    referenceLines,
  };
}
