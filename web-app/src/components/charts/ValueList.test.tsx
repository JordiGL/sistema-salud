// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import type { Metric } from '@/types/metrics';
import { ThresholdsProvider } from '@/components/thresholds/ThresholdsContext';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
import { CHART_CONFIGS } from './chart-configs';
import { ValueList } from './ValueList';

const metric = (id: string, day: number, extra: Partial<Metric>) =>
  ({ id, createdAt: `2026-03-${String(day).padStart(2, '0')}T08:00:00.000Z`, ...extra }) as Metric;

const renderList = (tab: 'bp' | 'weight', data: Metric[]) =>
  renderWithIntl(
    <ThresholdsProvider initialThresholds={DEFAULT_THRESHOLDS} metrics={data}>
      <ValueList config={CHART_CONFIGS[tab]} data={data} />
    </ThresholdsProvider>,
  );

describe('ValueList', () => {
  it('va del más nuevo al más antiguo, con lo que cambia cada uno', () => {
    renderList('weight', [metric('a', 1, { weight: 60.4 }), metric('b', 2, { weight: 60.1 }), metric('c', 3, { weight: 60.1 })]);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('Igual que el anterior')).toBeInTheDocument();
    expect(within(rows[1]).getByText('−0.3 que el anterior')).toBeInTheDocument();
    // El primero de todos no tiene con qué compararse.
    expect(within(rows[2]).queryByText(/que el anterior/)).toBeNull();
  });

  it('en la tensión, el cambio de las dos', () => {
    renderList('bp', [metric('a', 1, { bloodPressure: '120/80' }), metric('b', 2, { bloodPressure: '126/75' })]);
    expect(screen.getByText('+6/−5')).toBeInTheDocument();
  });

  it('la nota se abre desde su fila, y solo la tiene quien la lleva', () => {
    renderList('weight', [metric('a', 1, { weight: 60, notes: 'Después de comer' }), metric('b', 2, { weight: 61 })]);
    fireEvent.click(screen.getByRole('button', { name: 'Nota' }));
    expect(within(screen.getByRole('dialog')).getByText('Después de comer')).toBeInTheDocument();
  });

  it('con muchos, el resto sale con «Mostrar más»', () => {
    renderList('weight', Array.from({ length: 60 }, (_, i) => metric(`m${i}`, 1 + (i % 28), { weight: 60 })));
    expect(screen.getAllByRole('listitem')).toHaveLength(50);
    fireEvent.click(screen.getByRole('button', { name: /10/ }));
    expect(screen.getAllByRole('listitem')).toHaveLength(60);
  });
});
