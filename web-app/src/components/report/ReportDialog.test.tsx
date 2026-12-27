// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { ReportDialog } from './ReportDialog';
import { MeasuresProvider } from '@/components/measures-provider';
import type { Measure } from '@/lib/measures';
import type { ReportTemplate } from '@/lib/api';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
const useReportTemplates = vi.fn(() => ({ templates: [] as ReportTemplate[] }));
vi.mock('./report-templates-provider', () => ({ useReportTemplates: () => useReportTemplates() }));
// Radix usa el puntero y el desplazamiento, que jsdom no trae.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.scrollIntoView = () => {};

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

  it('sin plantillas no sale el selector', () => {
    renderWith(['pulse', 'weight']);
    expect(screen.queryByRole('combobox', { name: 'Plantilla' })).toBeNull();
  });

  it('una plantilla marca solo sus medidas, sin tocar los eventos; cambiar algo avisa, y va en la dirección', async () => {
    useReportTemplates.mockReturnValue({ templates: [{ id: 'aaaaaaaa', name: 'Corazón', measures: ['bloodPressure', 'pulse', 'glucose'] }] });
    const { user } = renderWith(['bloodPressure', 'pulse', 'weight']);
    const checked = (name: string) => (screen.getByRole('checkbox', { name }) as HTMLInputElement).checked;
    const choose = async (name: string) => {
      await user.click(screen.getByRole('combobox', { name: 'Plantilla' }));
      await user.click(await screen.findByRole('option', { name }));
    };
    await user.click(screen.getByRole('checkbox', { name: 'Eventos' }));
    await choose('Corazón');
    expect([checked('Tensión'), checked('Pulso'), checked('Peso'), checked('Eventos')]).toEqual([true, true, false, false]);
    expect(screen.getByText(/que el perfil ya no lleva: Glucosa/)).toBeTruthy();
    expect(screen.queryByText(/valen solo para este informe/)).toBeNull();

    await user.click(screen.getByRole('checkbox', { name: 'Peso' }));
    expect(screen.getByText(/valen solo para este informe/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Generar' }));
    const url = push.mock.calls[0][0] as string;
    expect(url).toContain('plantilla=aaaaaaaa');
    expect(url).not.toContain('Coraz');

    // La × quita la plantilla: todas marcadas, el selector vacío y con el foco.
    await user.click(screen.getByRole('button', { name: 'Quitar la plantilla' }));
    const select = screen.getByRole('combobox', { name: 'Plantilla' });
    expect(select.textContent).toBe('Plantilla');
    expect(document.activeElement).toBe(select);
    expect(screen.queryByRole('button', { name: 'Quitar la plantilla' })).toBeNull();
    expect([checked('Tensión'), checked('Pulso'), checked('Peso'), checked('Eventos')]).toEqual([true, true, true, false]);
    await user.click(screen.getByRole('button', { name: 'Generar' }));
    expect(push.mock.calls[1][0]).not.toContain('plantilla');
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
