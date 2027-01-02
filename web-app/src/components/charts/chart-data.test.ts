import { describe, it, expect } from 'vitest';
import type { CustomMeasure } from '@/lib/custom-measures';
import { computeStatuses } from '@/lib/thresholds';
import { DEFAULT_THRESHOLDS, NO_TREND } from '@/types/thresholds';
import type { Metric } from '@/types/metrics';
import { CHART_CONFIGS, customConfig } from './chart-configs';
import { bandPoints, chartPlot, chartPoints, limitLines, limitZone, usualGap, valueScale, weightLoss, withSegments, withTrend } from './chart-data';

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1, 12);
const metric = (day: number, extra: Partial<Metric>) =>
  ({ id: `m${day}`, createdAt: new Date(START + day * DAY).toISOString(), ...extra }) as Metric;
const points = (days: number[]) => days.map(day => ({ timestamp: START + day * DAY }));
const segments = (days: number[], config: Parameters<typeof withSegments>[1]) =>
  withSegments(points(days), config).map(p => p.segment);

const own = (extra: Partial<CustomMeasure>) =>
  customConfig({
    key: 'custom:1', name: 'Ferritina', unit: 'ng/ml', decimals: 0, group: 'vitals', archived: false,
    type: 'range', warning: { min: 30, max: 300 }, danger: { min: null, max: null }, trend: NO_TREND, ...extra,
  } as CustomMeasure);

describe('puntos de la gráfica', () => {
  it('cada registro lleva el valor y el estado de sus series', () => {
    const data = [metric(0, { bloodPressure: '150/80' }), metric(1, { bloodPressure: '120/70' })];
    const result = chartPoints(data, CHART_CONFIGS.bp.series, computeStatuses(data, DEFAULT_THRESHOLDS));
    expect(result[0]).toMatchObject({ timestamp: START, systolic_graph: 150, systolic_graph_status: 'danger', diastolic_graph: 80 });
    expect(result[1].systolic_graph_status).toBe('normal');
  });

  it('el peso lleva además por debajo de qué valor avisa', () => {
    const data = [metric(0, { weight: 80 }), metric(7, { weight: 79 })];
    const loss = weightLoss(CHART_CONFIGS.weight.series, DEFAULT_THRESHOLDS, data);
    const result = chartPoints(data, CHART_CONFIGS.weight.series, new Map(), loss?.limits);
    expect(result[1].lossWarning).toBeCloseTo(76);
    expect(result[1].lossDanger).toBeCloseTo(72);
    expect(weightLoss(CHART_CONFIGS.pulse.series, DEFAULT_THRESHOLDS, data)).toBeNull();
  });

  it('la tendencia es la media de los días de alrededor', () => {
    const data = withTrend([{ timestamp: START, pulse: 60 }, { timestamp: START + DAY, pulse: 80 }], CHART_CONFIGS.pulse.series);
    expect(data.map(p => p.pulse_trend)).toEqual([70, 70]);
  });
});

describe('límites', () => {
  it('las líneas de todas las series; si un valor se repite, queda la alerta', () => {
    expect(limitLines(CHART_CONFIGS.bp.series, DEFAULT_THRESHOLDS)).toEqual([
      { y: 129, level: 'warning' }, { y: 139, level: 'danger' }, { y: 84, level: 'warning' }, { y: 89, level: 'danger' },
    ]);
    const same = own({ warning: { min: null, max: 20 }, danger: { min: null, max: 20 } });
    expect(limitLines(same.series, DEFAULT_THRESHOLDS)).toEqual([{ y: 20, level: 'danger' }]);
  });

  it('la franja va entre los avisos, y abierta por el lado que no tiene', () => {
    expect(limitZone(CHART_CONFIGS.glucose.series, DEFAULT_THRESHOLDS)).toEqual({ min: 70, max: 180 });
    expect(limitZone(CHART_CONFIGS.spo2.series, DEFAULT_THRESHOLDS)).toEqual({ min: 95, max: null });
  });

  it('sin aviso por un lado, la franja llega hasta la alerta', () => {
    const config = own({ warning: { min: null, max: 20 }, danger: { min: 8, max: 24 } });
    expect(limitZone(config.series, DEFAULT_THRESHOLDS)).toEqual({ min: 8, max: 20 });
  });

  it('sin límites, solo con tendencia o con dos series no hay franja', () => {
    const none = { min: null, max: null };
    expect(limitZone(own({ warning: none, danger: none }).series, DEFAULT_THRESHOLDS)).toBeNull();
    expect(limitZone(own({ type: 'trend' }).series, DEFAULT_THRESHOLDS)).toBeNull();
    expect(limitZone(CHART_CONFIGS.bp.series, DEFAULT_THRESHOLDS)).toBeNull();
  });
});

describe('tramos de la línea', () => {
  it('se corta donde pasa mucho más tiempo del habitual', () => {
    expect(segments([0, 7, 14, 21, 110, 117], { form: 'line' })).toEqual([0, 0, 0, 0, 1, 1]);
  });

  it('a diario, unas vacaciones no la cortan: hace falta más de un mes', () => {
    expect(segments([0, 1, 2, 3, 24, 25], { form: 'line' })).toEqual([0, 0, 0, 0, 0, 0]);
    expect(segments([0, 1, 2, 3, 40, 41], { form: 'line' })).toEqual([0, 0, 0, 0, 1, 1]);
  });

  it('si lo habitual es medirse cada dos meses, dos meses no son un hueco', () => {
    expect(segments([0, 60, 125, 180], { form: 'line' })).toEqual([0, 0, 0, 0]);
  });

  it('en puntos no se une nada, ni dos mediciones del mismo instante', () => {
    expect(segments([0, 0, 1], { form: 'points' })).toEqual([0, 1, 2]);
  });

  it('en la temperatura se unen las tomas de un mismo episodio', () => {
    expect(segments([0, 0.3, 1.3, 9, 9.5], CHART_CONFIGS.temperature)).toEqual([0, 0, 0, 1, 1]);
  });

  it('los análisis van siempre unidos', () => {
    expect(segments([0, 10, 400], { form: 'lab' })).toEqual([0, 0, 0]);
  });

  it('la tendencia solo se corta en los huecos, aunque los puntos vayan sueltos', () => {
    expect(withSegments(points([0, 1, 2, 90, 91]), { form: 'points' }).map(p => p.trendSegment)).toEqual([0, 0, 0, 1, 1]);
  });

  it('sin mediciones o con una sola no falla', () => {
    expect(usualGap([])).toBe(30 * DAY);
    expect(segments([], { form: 'line' })).toEqual([]);
    expect(segments([3], { form: 'line' })).toEqual([0]);
  });
});

describe('forma de cada medida', () => {
  it('las propias, según su grupo', () => {
    expect(own({ group: 'vitals' }).form).toBe('points');
    expect(own({ group: 'body' }).form).toBe('line');
    expect(own({ group: 'lab' }).form).toBe('lab');
  });
});

describe('barras del mínimo al máximo', () => {
  const pulse = CHART_CONFIGS.pulse;
  const pulsePoints = (data: Metric[]) => chartPoints(data, pulse.series, computeStatuses(data, DEFAULT_THRESHOLDS));
  const hourly = (days: number, value = (i: number) => 70 + (i % 5)) =>
    pulsePoints(Array.from({ length: days * 24 }, (_, i) => metric(i / 24, { pulse: value(i) })));

  it('resume el día y cuenta las de fuera de límites, aunque solo marque los extremos', () => {
    const data = [0, 0.01, 0.02, 0.03].map((d, i) => metric(d, { pulse: [55, 130, 70, 58][i] }));
    const [point] = bandPoints(pulsePoints(data), pulse.series[0], 'day');
    expect(point.band).toMatchObject({ min: 55, max: 130, avg: 78, count: 4, out: 3, minStatus: 'warning', maxStatus: 'danger' });
    expect(point.pulse).toBe(78);
  });

  it('un 0 no es un pulso', () => {
    const [point] = bandPoints(pulsePoints([metric(0, { pulse: 70 }), metric(0.01, { pulse: 0 })]), pulse.series[0], 'day');
    expect(point.band).toMatchObject({ min: 70, count: 1 });
  });

  it('pocas mediciones, puntos; muchas, barras, y los ejes acaban donde la última', () => {
    expect(chartPlot(hourly(1), pulse, { mobile: true, ticks: 4 }).mode).toBe('dots');
    const plot = chartPlot(hourly(20), pulse, { mobile: true, ticks: 4 });
    expect(plot.mode).toBe('band');
    expect(plot.domain).toEqual([plot.data[0].band?.start, plot.data.at(-1)?.band?.end]);
  });

  it('por horas, el eje va de 0 a 24; la glucosa sale en puntos sin unir', () => {
    const plot = chartPlot(hourly(20), pulse, { mobile: false, clock: true, ticks: 7 });
    expect([plot.mode, plot.domain, plot.data.length]).toEqual(['band', [0, 24], 24]);
    const glucose = [metric(0, { values: { glucose: 90 } }), metric(1, { values: { glucose: 120 } })];
    const points = chartPlot(chartPoints(glucose, CHART_CONFIGS.glucose.series, new Map()), CHART_CONFIGS.glucose, { mobile: false, clock: true, ticks: 7 });
    expect(points.mode).toBe('dots');
    expect(points.data.map(p => [p.timestamp, p.segment])).toEqual([[13, 0], [13, 1]]);
  });
});

describe('dónde cae un solo valor', () => {
  const limits = (min: number | null, max: number | null) => [min, max].filter(v => v !== null).map(y => ({ y, level: 'warning' as const }));
  it.each([[48, 30, 300], [0, null, 35], [900, 30, 300], [5, 30, null]])('%s con límites %s y %s queda dentro de la recta', (value, min, max) => {
    const scale = valueScale(value, { min, max }, limits(min, max))!;
    for (const v of [value, min, max]) {
      if (v === null) continue;
      expect(scale.at(v)).toBeGreaterThanOrEqual(0);
      expect(scale.at(v)).toBeLessThan(1);
    }
  });
  it('sin límites no hay recta', () => expect(valueScale(48, null, [])).toBeNull());
});
