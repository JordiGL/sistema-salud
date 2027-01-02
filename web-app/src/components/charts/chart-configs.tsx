import { Activity, Ruler, Dumbbell, Flame, Heart, Percent, Scale, Droplets, Droplet, TestTube2, Thermometer, Waves } from 'lucide-react';
import type { CustomKey, CustomMeasure, MeasureGroup } from '@/lib/custom-measures';
import { isCustomKey } from '@/lib/custom-measures';
import { EXTRA_KEYS, EXTRA_MEASURES, type ExtraMeasure } from '@/lib/extra-measures';
import type { ReactNode } from 'react';
import { Metric } from '@/types/metrics';
import type { ChartForm, MetricChartConfig } from './chart-types';
import { numeric } from '@/lib/chart-utils';
import { parseBloodPressure } from '@/lib/thresholds';

const ICON_CLASS = 'text-muted-foreground';

export type ChartTab = 'bp' | 'pulse' | 'weight' | 'spo2' | 'ca125' | ExtraMeasure | CustomKey;
export type DashboardTab = 'history' | 'new' | ChartTab | 'settings';

const EXTRA_ICONS: Record<ExtraMeasure, ReactNode> = {
  glucose: <Droplet size={32} className={ICON_CLASS} />,
  hba1c: <Percent size={32} className={ICON_CLASS} />,
  temperature: <Thermometer size={32} className={ICON_CLASS} />,
  bodyFat: <Scale size={32} className={ICON_CLASS} />,
  muscleMass: <Dumbbell size={32} className={ICON_CLASS} />,
  bodyWater: <Waves size={32} className={ICON_CLASS} />,
  basalMetabolism: <Flame size={32} className={ICON_CLASS} />,
};

const EXTRA_FORM: Record<ExtraMeasure, ChartForm> = {
  glucose: 'points',
  temperature: 'points',
  hba1c: 'lab',
  bodyFat: 'line',
  muscleMass: 'line',
  bodyWater: 'line',
  basalMetabolism: 'line',
};

/** Las medidas propias, según el grupo que se eligió al crearlas. */
const GROUP_FORM: Record<MeasureGroup, ChartForm> = { vitals: 'points', body: 'line', lab: 'lab' };

/** Una medida de serie nueva: su valor sale de `metric.values` y sus umbrales, de los de su clave. */
const extraConfig = (key: ExtraMeasure): MetricChartConfig => {
  const info = EXTRA_MEASURES[key];
  const hasLimits = [info.thresholds.warning, info.thresholds.danger].some((r) => r.min !== null || r.max !== null);
  return {
    exportName: `${key}_data`,
    icon: EXTRA_ICONS[key],
    unit: info.unit,
    form: EXTRA_FORM[key],
    // Un día y medio: une las tomas de un episodio de fiebre, no las de dos episodios.
    ...(key === 'temperature' ? { joinWithinHours: 36 } : {}),
    ...(key === 'glucose' ? { byHour: true } : {}),
    filterBy: 'context',
    yScale: { minSpan: info.decimals ? 2 : 20 },
    avgDecimals: info.decimals,
    series: [{
      key,
      ...(hasLimits ? { thresholdKey: key } : {}),
      getValue: m => numeric(m.values?.[key]),
      // Sin umbrales por defecto también puede tenerlos si el usuario los pone: el estado manda.
      statusKey: key,
      labelKey: key,
      color: 'var(--chart-metric)',
    }],
  };
};

/** Una medida propia: sus límites y nombre los puso el usuario. */
export const customConfig = (measure: CustomMeasure): MetricChartConfig => {
  const { key, name, unit, decimals, warning, danger, type } = measure;
  return {
    exportName: `${name.replace(/[^\p{L}\p{N}]+/gu, '_')}_data`,
    icon: <Ruler size={32} className={ICON_CLASS} />,
    unit,
    form: GROUP_FORM[measure.group],
    filterBy: 'context',
    yScale: { minSpan: decimals ? 2 : 20 },
    avgDecimals: decimals,
    series: [{
      key,
      // Con «Tendencia» no hay límites que dibujar.
      ...(type === 'trend' ? {} : { levels: { warning, danger } }),
      getValue: m => numeric(m.values?.[key]),
      statusKey: key,
      labelKey: key,
      label: name,
      color: 'var(--chart-metric)',
    }],
  };
};

/** Configuración de la gráfica de una pestaña; las medidas propias salen de su definición. */
export function chartConfigFor(tab: ChartTab, custom: readonly CustomMeasure[]): MetricChartConfig | null {
  if (isCustomKey(tab)) {
    const measure = custom.find((m) => m.key === tab);
    return measure ? customConfig(measure) : null;
  }
  return CHART_CONFIGS[tab];
}

export const CHART_CONFIGS: Record<Exclude<ChartTab, CustomKey>, MetricChartConfig> = {
  ...(Object.fromEntries(EXTRA_KEYS.map((key) => [key, extraConfig(key)])) as Record<ExtraMeasure, MetricChartConfig>),
  bp: {
    exportName: 'tension_arterial',
    icon: <Activity size={32} className={ICON_CLASS} />,
    unit: 'mmHg',
    form: 'pressure',
    filterBy: 'context',
    yScale: { minSpan: 40 },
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
  },
  pulse: {
    exportName: 'pulsaciones_data',
    icon: <Heart size={32} className={ICON_CLASS} />,
    unit: 'bpm',
    form: 'points',
    band: 'range',
    byHour: true,
    filterBy: 'context',
    yScale: { minSpan: 40 },
    series: [{ key: 'pulse', thresholdKey: 'pulse', getValue: m => numeric(m.pulse), labelKey: 'pulseTitle', color: 'var(--chart-metric)' }],
  },
  weight: {
    exportName: 'peso_data',
    icon: <Scale size={32} className={ICON_CLASS} />,
    unit: 'kg',
    form: 'line',
    filterBy: 'location',
    yScale: { minSpan: 10 },
    avgDecimals: 1,
    series: [{ key: 'weight', thresholdKey: 'weight', getValue: m => numeric(m.weight), statusKey: 'weight', labelKey: 'weightTitle', color: 'var(--chart-metric)' }],
  },
  spo2: {
    exportName: 'spo2_data',
    icon: <Droplets size={32} className={ICON_CLASS} />,
    unit: '%',
    form: 'points',
    band: 'low',
    byHour: true,
    filterBy: 'context',
    yScale: { minSpan: 10, max: 100 },
    series: [{ key: 'spo2', thresholdKey: 'spo2', getValue: m => numeric(m.spo2), labelKey: 'spo2Title', color: 'var(--chart-metric)' }],
  },
  ca125: {
    exportName: 'ca125_data',
    icon: <TestTube2 size={32} className={ICON_CLASS} />,
    unit: 'U/ml',
    form: 'lab',
    filterBy: 'context',
    yScale: { minSpan: 20, fromZero: true },
    series: [{ key: 'ca125', thresholdKey: 'ca125', getValue: m => numeric(m.ca125), labelKey: 'ca125Title', color: 'var(--chart-metric)' }],
  },
};
