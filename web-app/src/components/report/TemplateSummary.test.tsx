// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { TemplateMissing, TemplateSummary } from './TemplateSummary';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
import type { CustomMeasure } from '@/lib/custom-measures';
import { computeStatuses } from '@/lib/thresholds';
import type { Metric } from '@/types/metrics';

const NONE = { min: null, max: null };
const ferritin: CustomMeasure = {
  key: 'custom:fe', name: 'Ferritina', unit: 'ng/mL', decimals: 0, min: 0, max: 9999, group: 'lab', type: 'range',
  trend: { direction: 'down', days: null, warningPct: null, dangerPct: null }, warning: NONE, danger: { min: 15, max: 300 }, archived: false,
};
const period = { from: '2026-10-01', to: '2026-12-01' };
const metrics: Metric[] = [
  { id: 'a', createdAt: '2026-05-10T10:00:00Z', values: { 'custom:fe': 12 } },
  { id: 'b', createdAt: '2026-11-10T10:00:00Z', pulse: 70 },
  { id: 'c', createdAt: '2026-11-20T10:00:00Z', pulse: 78 },
];
const summary = (custom = ferritin) =>
  renderWithIntl(<TemplateSummary metrics={metrics} period={period} charts={['pulse', 'custom:fe']} custom={[custom]}
    statuses={computeStatuses(metrics, DEFAULT_THRESHOLDS, [custom])} thresholds={DEFAULT_THRESHOLDS} />);
const row = (name: RegExp) => within(screen.getByRole('row', { name }));

describe('informe con plantilla', () => {
  it('va por grupos, con el anterior y el cambio', () => {
    summary();
    expect(screen.getByRole('rowheader', { name: 'Constantes' })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: /^Análisis · Hierro/ })).toBeTruthy();
    for (const text of ['78', '70', '+8', '60 – 100']) expect(row(/^Pulso/).getByText(text)).toBeTruthy();
  });

  it('un valor de antes del periodo lo dice, y el rango vale con solo límites de alerta', () => {
    summary();
    for (const text of ['12', 'Antes del periodo', '15 – 300']) expect(row(/^Ferritina/).getByText(text)).toBeTruthy();
  });

  it('con aviso y alerta, el rango es el del límite que antes avisa', () => {
    summary({ ...ferritin, warning: { min: 30, max: null } });
    expect(row(/^Ferritina/).getByText('30 – 300')).toBeTruthy();
  });

  it('lo que el perfil ya no lleva no se da por «Sin datos»', () => {
    renderWithIntl(<TemplateMissing metrics={metrics} period={period} charts={['pulse', 'weight']} custom={[]} notCarried={[{ key: 'temperature' }]} />);
    expect(screen.getByText('Peso')).toBeTruthy();
    expect(screen.getByText(/ya no lleva.*Temperatura/)).toBeTruthy();
  });
});
