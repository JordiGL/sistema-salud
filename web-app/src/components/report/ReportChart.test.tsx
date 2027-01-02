// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { CHART_CONFIGS, type ChartTab } from '@/components/charts/chart-configs';
import { computeStatuses } from '@/lib/thresholds';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
import type { Metric } from '@/types/metrics';
import { ReportChart } from './ReportChart';

const DAY = 86_400_000;
const metric = (day: number, extra: Partial<Metric>) =>
  ({ id: `m${day}`, createdAt: new Date(Date.UTC(2026, 2, 1, 8) + day * DAY).toISOString(), ...extra }) as Metric;

const draw = (tab: Exclude<ChartTab, `custom:${string}`>, data: Metric[]) =>
  renderWithIntl(
    <ReportChart config={CHART_CONFIGS[tab]} metrics={data} allMetrics={data} events={[]} statuses={computeStatuses(data, DEFAULT_THRESHOLDS)} thresholds={DEFAULT_THRESHOLDS} />,
  ).container;

describe('gráficas del informe', () => {
  it('tensión: una barra por medición, y cada extremo con su propio estado', () => {
    const chart = draw('bp', [metric(0, { bloodPressure: '150/80' }), metric(1, { bloodPressure: '120/87' }), metric(2, { bloodPressure: '118/76' })]);
    expect(chart.querySelectorAll('.pressure-bar')).toHaveLength(3);
    expect([...chart.querySelectorAll('.pressure-dots [data-status]')].map(d => d.getAttribute('data-status'))).toEqual(['danger', 'warning']);
    // Los normales: dos sistólicas llenas y dos diastólicas huecas.
    expect(chart.querySelectorAll('.pressure-dots circle')).toHaveLength(4);
    expect(chart.querySelectorAll('.pressure-dots circle[fill="var(--card)"]')).toHaveLength(2);
    expect(screen.getByText('Diastólica')).toBeInTheDocument();
  });

  it('tensión: varias tomas del mismo momento no se dibujan una encima de otra', () => {
    const at = (id: string, minutes: number) => ({ ...metric(5, { bloodPressure: '125/80' }), id, createdAt: new Date(Date.UTC(2026, 2, 6, 8, minutes)).toISOString() }) as Metric;
    const chart = draw('bp', [metric(0, { bloodPressure: '120/80' }), at('a', 0), at('b', 4), at('c', 8), metric(10, { bloodPressure: '120/80' })]);
    const xs = [...chart.querySelectorAll('.pressure-bar')].map(b => Number(b.getAttribute('x1')));
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(13.9);
  });

  it('tensión: un dato mal escrito no dibuja nada', () => {
    const chart = draw('bp', [metric(0, { bloodPressure: '120/80' }), metric(1, { bloodPressure: '118' })]);
    expect(chart.querySelectorAll('.pressure-bar')).toHaveLength(1);
    expect(chart.querySelectorAll('.pressure-dots circle')).toHaveLength(2);
  });

  it('tensión: con demasiadas para una barra cada una, puntos y tendencia', () => {
    const chart = draw('bp', Array.from({ length: 91 }, (_, i) => metric(i, { bloodPressure: '120/80' })));
    expect(chart.querySelectorAll('.pressure-bar')).toHaveLength(0);
    expect(chart.querySelectorAll('.dense-dots')).toHaveLength(2);
    expect(chart.querySelectorAll('.trend-line')).toHaveLength(2);
  });

  it('glucosa: la franja de los límites y ninguna línea entre puntos', () => {
    const chart = draw('glucose', [metric(0, { values: { glucose: 90 } }), metric(1, { values: { glucose: 150 } }), metric(2, { values: { glucose: 110 } })]);
    expect(chart.querySelectorAll('.limit-zone')).toHaveLength(1);
    const drawn = [...chart.querySelectorAll('path[fill="none"]:not(.recharts-curve)')].map(p => p.getAttribute('d') ?? '');
    expect(drawn.filter(d => d.includes('L'))).toEqual([]);
    expect(screen.getByText('Dentro de los límites')).toBeInTheDocument();
  });

  it('peso: la línea se corta en los meses sin datos', () => {
    const chart = draw('weight', [0, 7, 14, 120, 127].map(day => metric(day, { weight: 70 })));
    const line = [...chart.querySelectorAll('path')].map(p => p.getAttribute('d') ?? '').find(d => /^M[\d. ]+L[\d. ]+L[\d. ]+M/.test(d));
    expect(line?.match(/M/g)).toHaveLength(2);
  });

  it('pulso con muchas mediciones: una barra por día, con sus extremos fuera de límites marcados', () => {
    const data = Array.from({ length: 240 }, (_, i) => metric(i / 8, { pulse: i === 100 ? 130 : 70 + (i % 8) }));
    const chart = draw('pulse', data);
    expect(chart.querySelectorAll('.range-bar').length).toBeGreaterThanOrEqual(30);
    expect(chart.querySelectorAll('.range-marks [data-status="danger"]')).toHaveLength(1);
    expect(chart.querySelectorAll('.limit-zone')).toHaveLength(0);
    expect(screen.getByText('Del mínimo al máximo de cada día')).toBeInTheDocument();
  });

  it('análisis: la línea con cada valor escrito, también el 0', () => {
    const chart = draw('ca125', [0, 40, 90].map((day, i) => metric(day, { ca125: [58, 0, 24][i] })));
    expect([...chart.querySelectorAll('.lab-values text')].map(t => t.textContent).sort()).toEqual(['0', '24', '58']);
    expect(chart.querySelectorAll('.limit-zone')).toHaveLength(1);
  });

  it('análisis con una sola medición: dónde cae, sin gráfica', () => {
    const chart = draw('ca125', [metric(0, { ca125: 48 })]);
    expect(chart.querySelector('.recharts-surface')).toBeNull();
    expect(screen.getByTestId('single-value')).toHaveTextContent('48');
    expect(chart.querySelector('[data-testid="single-value"] [data-status="warning"]')).not.toBeNull();
  });
});
