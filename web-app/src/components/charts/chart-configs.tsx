import { Activity, Heart, Scale, Droplets, TestTube2 } from 'lucide-react';
import { Metric } from '@/types/metrics';
import { MetricChartConfig } from './MetricChart';
import { numeric, paddedDomain } from '@/lib/chart-utils';
import { parseBloodPressure } from '@/lib/thresholds';

const ICON_CLASS = 'text-muted-foreground';

export type ChartTab = 'bp' | 'pulse' | 'weight' | 'spo2' | 'ca125';
export type DashboardTab = 'history' | ChartTab | 'settings';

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
        thresholdKey: 'systolic',
        // Se calcula aquí a partir de "120/80": no depende de quién haya traído los datos.
        getValue: (m: Metric) => parseBloodPressure(m.bloodPressure)?.sys ?? null,
        labelKey: 'systolic',
        color: 'var(--chart-systolic)',
        stats: { colorClass: 'text-foreground', bgClass: 'bg-card' },
      },
      {
        key: 'diastolic_graph',
        thresholdKey: 'diastolic',
        getValue: (m: Metric) => parseBloodPressure(m.bloodPressure)?.dia ?? null,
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
    series: [{ key: 'pulse', thresholdKey: 'pulse', getValue: m => numeric(m.pulse), labelKey: 'pulseTitle', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'measurementContext', 'pulse', 'notes'],
  },
  weight: {
    exportName: 'peso_data',
    icon: <Scale size={32} className={ICON_CLASS} />,
    unit: 'kg',
    filterBy: 'location',
    yDomain: paddedDomain(5),
    showLast: true,
    avgDecimals: 1,
    series: [{ key: 'weight', getValue: m => numeric(m.weight), statusKey: 'weight', labelKey: 'weightTitle', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'weightLocation', 'weight', 'notes'],
  },
  spo2: {
    exportName: 'spo2_data',
    icon: <Droplets size={32} className={ICON_CLASS} />,
    unit: '%',
    filterBy: 'context',
    yDomain: [90, 100],
    series: [{ key: 'spo2', thresholdKey: 'spo2', getValue: m => numeric(m.spo2), labelKey: 'spo2Title', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'measurementContext', 'spo2', 'notes'],
  },
  ca125: {
    exportName: 'ca125_data',
    icon: <TestTube2 size={32} className={ICON_CLASS} />,
    unit: 'U/ml',
    filterBy: 'context',
    yDomain: values => (values.length === 0 ? [0, 'auto'] : [0, Math.ceil(Math.max(...values) * 1.2)]),
    showAvg: false,
    series: [{ key: 'ca125', thresholdKey: 'ca125', getValue: m => numeric(m.ca125), labelKey: 'ca125Title', color: 'var(--chart-metric)' }],
    tableColumns: ['createdAt', 'measurementContext', 'ca125', 'notes'],
  },
};
