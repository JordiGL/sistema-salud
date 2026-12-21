// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { ReportDialog } from './ReportDialog';
import { MeasuresProvider } from '@/components/measures-provider';
import type { Measure } from '@/lib/measures';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const renderWith = (measures: readonly Measure[]) =>
  renderWithIntl(
    <MeasuresProvider measures={measures}>
      <ReportDialog open onOpenChange={() => {}} />
    </MeasuresProvider>,
  );

describe('ReportDialog', () => {
  it('ofrece todas las gráficas si el perfil lleva todas las medidas', () => {
    renderWith(['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight']);
    for (const name of ['Tensión', 'Pulso', 'Oxígeno', 'CA125', 'Peso']) {
      expect(screen.getByRole('checkbox', { name })).toBeTruthy();
    }
  });

  it('un botón quita o marca todas las medidas, sin tocar los eventos', () => {
    renderWith(['pulse', 'weight']);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar todas' }));
    expect(screen.getByText('0 de 2')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: 'Pulso' }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: 'Eventos' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Seleccionar todas' }));
    expect(screen.getByText('2 de 2')).toBeTruthy();
  });

  it('no ofrece las gráficas de las medidas desactivadas', () => {
    renderWith(['pulse', 'weight']);
    expect(screen.getByRole('checkbox', { name: 'Pulso' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Peso' })).toBeTruthy();
    for (const name of ['Tensión', 'Oxígeno', 'CA125']) {
      expect(screen.queryByRole('checkbox', { name })).toBeNull();
    }
  });
});
