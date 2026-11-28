import { Activity, Heart, Scale, Droplets, TestTube2 } from 'lucide-react';
import { Metric } from '@/types/metrics';
import { MetricChartConfig } from './MetricChart';

const ICON_CLASS = 'text-muted-foreground';

/** Convierte un campo opcional del registro en número, o null si no hay valor. */
const numeric = (value: unknown): number | null =>
  value === null || value === undefined || value === '' || isNaN(Number(value)) ? null : Number(value);

/** Eje Y ajustado a los datos con un margen fijo por arriba y por abajo. */
const paddedDomain = (padding: number) => (values: number[]): [number | string, number | string] =>
  values.length === 0
    ? ['auto', 'auto']
    : [Math.floor(Math.max(0, Math.min(...values) - padding)), Math.ceil(Math.max(...values) + padding)];

export type ChartTab = 'bp' | 'pulse' | 'weight' | 'spo2' | 'ca125';

export const CHART_CONFIGS: Record<ChartTab, MetricChartConfig> = {
  bp: {
    exportName: 'tension_arterial',
    icon: <Activity size={32} className={ICON_CLASS} />,
    unit: 'mmHg',
    filterBy: 'context',
    yDomain: [40, 200],
    series: [
      {
        key: 'systolic_graph',
        getValue: (m: Metric) => numeric(m.systolic_graph),
        labelKey: 'systolic',
        color: 'var(--chart-systolic)',
        stats: { colorClass: 'text-foreground', bgClass: 'bg-card' },
      },
      {
        key: 'diastolic_graph',
        getValue: (m: Metric) => numeric(m.diastolic_graph),
        labelKey: 'diastolic',
        color: 'var(--chart-diastolic)',
      },
    ],
    tableColumns: ['createdAt', 'measurementContext', 'bloodPressure', 'notes'],
  },
  pulse: {
    exportName: 'pulsaciones_data',
    icon: <Heart size={32} className={ICON_CLASS} />,
    unit: 'bpm',
    filterBy: 'context',
    yDomain: [40, 180],
    series: [{ key: 'pulse', getValue: m => numeric(m.pulse), labelKey: 'pulseTitle', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'measurementContext', 'pulse', 'notes'],
  },
  weight: {
    exportName: 'peso_data',
    icon: <Scale size={32} className={ICON_CLASS} />,
    unit: 'Kg',
    filterBy: 'location',
    yDomain: paddedDomain(5),
    showAvg: false,
    series: [{ key: 'weight', getValue: m => numeric(m.weight), labelKey: 'weightTitle', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'weightLocation', 'weight', 'notes'],
  },
  spo2: {
    exportName: 'spo2_data',
    icon: <Droplets size={32} className={ICON_CLASS} />,
    unit: '%',
    filterBy: 'context',
    yDomain: [90, 100],
    series: [{ key: 'spo2', getValue: m => numeric(m.spo2), labelKey: 'spo2Title', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'measurementContext', 'spo2', 'notes'],
  },
  ca125: {
    exportName: 'ca125_data',
    icon: <TestTube2 size={32} className={ICON_CLASS} />,
    unit: 'U/ml',
    filterBy: 'context',
    yDomain: values => (values.length === 0 ? [0, 'auto'] : [0, Math.ceil(Math.max(...values) * 1.2)]),
    showAvg: false,
    series: [{ key: 'ca125', getValue: m => numeric(m.ca125), labelKey: 'ca125Title', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'measurementContext', 'ca125', 'notes'],
  },
};
