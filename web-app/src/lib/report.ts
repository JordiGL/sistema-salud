import type { HealthEvent, Metric } from '@/types/metrics';
import { toAppDateTime } from './app-time';
import { calculateStats } from './stats';
import { numeric } from './chart-utils';
import { EXTRA_KEYS, EXTRA_MEASURES } from './extra-measures';
import { isCustomKey, type CustomKey, type CustomMeasure } from './custom-measures';
import { parseBloodPressure, type MetricStatuses } from './thresholds';

/** Gráficas que se pueden incluir en el informe (las mismas pestañas de la app). */
export const REPORT_CHARTS = ['bp', 'pulse', 'spo2', 'ca125', 'weight', ...EXTRA_KEYS] as const;
export type ReportChart = (typeof REPORT_CHARTS)[number] | CustomKey;
export type ReportSection = ReportChart | 'events';
export const REPORT_SECTIONS: ReportSection[] = [...REPORT_CHARTS, 'events'];

/** Sencillo: una o dos páginas para una visita rápida. Completo: con gráficas y todo lo fuera de rango. */
export const REPORT_TYPES = ['simple', 'full'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

/** En el informe sencillo, cuántas alertas recientes se listan como máximo. */
export const SIMPLE_ALERTS = 6;

/** Eventos del informe: todos los del periodo o el último de cada tipo (aunque sea anterior al periodo). */
export type ReportEvents = 'all' | 'last';

/** El evento más reciente de cada tipo hasta el final del periodo, del más reciente al más antiguo. */
export function lastEventPerType(events: HealthEvent[], period: ReportPeriod): HealthEvent[] {
  const time = (e: HealthEvent) => new Date(e.date || e.createdAt).getTime();
  const latest = new Map<string, HealthEvent>();
  for (const e of events) {
    if (toAppDateTime(e.date || e.createdAt).date > period.to) continue;
    const current = latest.get(e.type);
    if (!current || time(e) > time(current)) latest.set(e.type, e);
  }
  return [...latest.values()].sort((a, b) => time(b) - time(a));
}

/** Parámetro con el `id` de la plantilla elegida. El nombre no va en la dirección: puede decir algo de la salud. */
export const TEMPLATE_PARAM = 'plantilla';

export const REPORT_PRESETS = ['1m', '3m', '6m', '1y'] as const;
export type ReportPreset = (typeof REPORT_PRESETS)[number];
const PRESET_MONTHS: Record<ReportPreset, number> = { '1m': 1, '3m': 3, '6m': 6, '1y': 12 };

export interface ReportPeriod {
  /** AAAA-MM-DD, en la zona de la app, ambos incluidos. */
  from: string;
  to: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Periodo de un preajuste: desde el mismo día de hace N meses hasta hoy. */
export function presetPeriod(preset: ReportPreset, now: Date = new Date()): ReportPeriod {
  const to = toAppDateTime(now).date;
  const [y, m, d] = to.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1 - PRESET_MONTHS[preset], d));
  // 31 de marzo - 1 mes = 31 de febrero → se queda en el último día de febrero.
  if (start.getUTCDate() !== d) start.setUTCDate(0);
  return { from: start.toISOString().slice(0, 10), to };
}

/** Lee el periodo y las secciones de la URL del informe; lo que falte o no sea válido, por defecto. */
export function parseReportParams(params: Record<string, string | string[] | undefined>, now = new Date()) {
  const one = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : undefined);
  const from = one('desde');
  const to = one('hasta');
  const period = from && to && DATE_RE.test(from) && DATE_RE.test(to) && from <= to ? { from, to } : presetPeriod('3m', now);
  const type: ReportType = one('tipo') === 'completo' ? 'full' : 'simple';
  const events: ReportEvents = one('eventos') === 'ultimo' ? 'last' : 'all';
  const asked = one('incluir')?.split(',').filter((s): s is ReportSection => (REPORT_SECTIONS as string[]).includes(s) || isCustomKey(s));
  return { type, events, period, sections: asked && asked.length > 0 ? asked : REPORT_SECTIONS };
}

export function reportQuery(type: ReportType, period: ReportPeriod, sections: ReportSection[], events: ReportEvents = 'all'): string {
  return new URLSearchParams({
    tipo: type === 'full' ? 'completo' : 'sencillo',
    desde: period.from,
    hasta: period.to,
    incluir: sections.join(','),
    eventos: events === 'last' ? 'ultimo' : 'todos',
  }).toString();
}

const inPeriod = (value: string, { from, to }: ReportPeriod) => {
  const day = toAppDateTime(value).date;
  return day >= from && day <= to;
};

/** Registros y eventos del periodo, del más antiguo al más reciente. */
export function filterPeriod(metrics: Metric[], events: HealthEvent[], period: ReportPeriod) {
  const time = (v: string) => new Date(v).getTime();
  return {
    metrics: metrics.filter(m => inPeriod(m.createdAt, period)).sort((a, b) => time(a.createdAt) - time(b.createdAt)),
    events: events.filter(e => inPeriod(e.date || e.createdAt, period)).sort((a, b) => time(a.date || a.createdAt) - time(b.date || b.createdAt)),
  };
}

/** Una fila del resumen: una medida con su unidad y de dónde sale su valor y su estado. */
export interface ReportMeasure {
  key: keyof MetricStatuses;
  chart: ReportChart;
  unit: string;
  decimals: number;
  getValue: (m: Metric) => number | null;
  /** Sin media: interesan el último valor, el mínimo y el máximo (peso y análisis). */
  noAvg?: boolean;
}

/** Aquí un 0 no es un resultado, sino un hueco: no cuenta. En los análisis y las propias, sí. */
export const NEVER_ZERO: readonly string[] = ['systolic', 'diastolic', 'pulse', 'spo2', 'weight'];
const positive = (value: unknown) => numeric(value) || null;

export const REPORT_MEASURES: ReportMeasure[] = [
  { key: 'systolic', chart: 'bp', unit: 'mmHg', decimals: 0, getValue: m => positive(parseBloodPressure(m.bloodPressure)?.sys) },
  { key: 'diastolic', chart: 'bp', unit: 'mmHg', decimals: 0, getValue: m => positive(parseBloodPressure(m.bloodPressure)?.dia) },
  { key: 'pulse', chart: 'pulse', unit: 'bpm', decimals: 0, getValue: m => positive(m.pulse) },
  { key: 'spo2', chart: 'spo2', unit: '%', decimals: 0, getValue: m => positive(m.spo2) },
  { key: 'ca125', chart: 'ca125', unit: 'U/ml', decimals: 1, getValue: m => numeric(m.ca125), noAvg: true },
  { key: 'weight', chart: 'weight', unit: 'kg', decimals: 1, getValue: m => positive(m.weight), noAvg: true },
  ...EXTRA_KEYS.map((key): ReportMeasure => ({
    key,
    chart: key,
    unit: EXTRA_MEASURES[key].unit,
    decimals: EXTRA_MEASURES[key].decimals,
    getValue: m => numeric(m.values?.[key]),
    ...(key === 'hba1c' ? { noAvg: true } : {}),
  })),
];

/** Las medidas del informe: las de serie y las propias del perfil. */
export const reportMeasures = (custom: readonly CustomMeasure[]): ReportMeasure[] => [
  ...REPORT_MEASURES,
  ...custom.map((m): ReportMeasure => ({
    key: m.key,
    chart: m.key,
    unit: m.unit,
    decimals: m.decimals,
    getValue: x => numeric(x.values?.[m.key]),
    ...(m.group === 'lab' ? { noAvg: true } : {}),
  })),
];

export interface MeasureSummary {
  measure: ReportMeasure;
  first: number;
  last: number;
  /** Fecha (ISO) de la última medición. */
  lastAt: string;
  avg: number;
  min: number;
  max: number;
  count: number;
  outOfRange: number;
}

/** Resumen de cada medida con datos en el periodo (`metrics` ya ordenados del más antiguo al más reciente). */
export function summarize(metrics: Metric[], statuses: Map<string, MetricStatuses>, charts: ReportChart[], custom: readonly CustomMeasure[] = []): MeasureSummary[] {
  return reportMeasures(custom).filter(m => charts.includes(m.chart)).flatMap(measure => {
    const rows = metrics
      .map(m => ({ value: measure.getValue(m), at: m.createdAt, status: statuses.get(m.id)?.[measure.key] ?? 'normal' }))
      .filter((r): r is { value: number; at: string; status: MetricStatuses[keyof MetricStatuses] } => r.value !== null);
    const stats = calculateStats(rows.map(r => r.value), measure.decimals);
    if (!stats) return [];
    return [{
      measure,
      ...stats,
      first: rows[0].value,
      last: rows[rows.length - 1].value,
      lastAt: rows[rows.length - 1].at,
      count: rows.length,
      outOfRange: rows.filter(r => r.status !== 'normal').length,
    }];
  });
}

/** Cambio en % del primer al último valor, con un decimal; null si no se puede calcular. */
export function changePct(first: number, last: number): number | null {
  if (!first) return null;
  return Math.round(((last - first) / first) * 1000) / 10;
}

export interface LatestValue {
  measure: ReportMeasure;
  /** `earlier`: es de antes del periodo. */
  last: { id: string; value: number; at: string; earlier: boolean };
  previous: { value: number; at: string } | null;
}

/**
 * Para un informe de plantilla: el último valor de cada medida hasta el final del periodo, aunque
 * sea de antes, y el anterior a él. `missing`, lo pedido de lo que no hay ningún valor.
 */
export function latestValues(metrics: Metric[], period: ReportPeriod, charts: ReportChart[], custom: readonly CustomMeasure[] = []) {
  const past = metrics
    .filter(m => toAppDateTime(m.createdAt).date <= period.to)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const rows = reportMeasures(custom).filter(m => charts.includes(m.chart)).flatMap((measure): LatestValue[] => {
    const values = past.flatMap(m => {
      const value = measure.getValue(m);
      return value === null ? [] : [{ id: m.id, value, at: m.createdAt }];
    });
    const last = values.at(-1);
    if (!last) return [];
    const previous = values.at(-2);
    return [{
      measure,
      last: { ...last, earlier: toAppDateTime(last.at).date < period.from },
      previous: previous ? { value: previous.value, at: previous.at } : null,
    }];
  });
  return { rows, missing: charts.filter(chart => !rows.some(row => row.measure.chart === chart)) };
}
