// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import type { Metric } from '@/types/metrics';
import { SourceMark } from './SourceMark';

const metric = (extra: Partial<Metric>): Metric => ({ id: '1', createdAt: '2026-12-01T10:00:00Z', pulse: 72, ...extra });

describe('SourceMark', () => {
  it('no sale en las mediciones escritas a mano', () => {
    renderWithIntl(<SourceMark metric={metric({ source: 'manual' })} value="pulse" />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('dice con qué dispositivo se midió, y al tocarlo se abre una ventana', () => {
    renderWithIntl(<SourceMark metric={metric({ source: 'bluetooth', sourceName: 'H6M 123' })} value="pulse" />);
    const mark = screen.getByRole('button', { name: 'Pulso: Bluetooth · H6M 123' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(mark);
    expect(screen.getByRole('dialog', { name: 'Pulso' })).toHaveTextContent(/72bpm.*Bluetooth · H6M 123/);
  });

  it('solo sale junto a lo que midió el dispositivo', () => {
    const mixed = metric({ values: { glucose: 104 }, source: 'bluetooth', sourceName: 'Contour', sources: { glucose: 'Contour' } });
    renderWithIntl(<><SourceMark metric={mixed} value="pulse" /><SourceMark metric={mixed} value="glucose" /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Glucosa: Bluetooth · Contour' }));
    expect(screen.getAllByRole('button', { name: /Bluetooth/, hidden: true })).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Glucosa' })).toHaveTextContent(/104mg\/dL/);
  });
});
