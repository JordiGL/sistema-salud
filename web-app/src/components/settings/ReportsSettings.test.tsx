// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { MeasuresProvider } from '@/components/measures-provider';
import { ProfileProvider } from '@/components/profiles/profile-context';
import { ReportTemplatesProvider } from '@/components/report/report-templates-provider';
import { ApiError, reportTemplatesApi, type ReportTemplate } from '@/lib/api';
import type { ProfileMeasure } from '@/lib/measures';
import type { Profile } from '@/types/profile';
import { toast } from 'sonner';
import { ReportsSettings } from './ReportsSettings';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, reportTemplatesApi: { list: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn() } };
});
const api = vi.mocked(reportTemplatesApi);

const HEART: ReportTemplate = { id: 'aaaaaaaa', name: 'Corazón', measures: ['pulse', 'spo2'] };
const SUGAR: ReportTemplate = { id: 'dddddddd', name: 'Azúcar', measures: ['weight'] };
const rosa: Profile = { id: 'p1', name: 'Rosa', role: 'owner', alerts: false, reminders: false };

const open = async (list: ReportTemplate[] = [HEART], measures: readonly ProfileMeasure[] = ['pulse', 'spo2', 'weight', 'ca125'], onDirtyChange?: (dirty: boolean) => void) => {
  api.list.mockResolvedValue(list);
  const { user } = renderWithIntl(
    <ProfileProvider profile={rosa} profiles={[rosa]}>
      <MeasuresProvider measures={measures}>
        <ReportTemplatesProvider><ReportsSettings onDirtyChange={onDirtyChange} /></ReportTemplatesProvider>
      </MeasuresProvider>
    </ProfileProvider>,
  );
  await screen.findByRole('heading', { name: 'Nueva plantilla' });
  return user;
};
const save = () => screen.getByRole('button', { name: 'Guardar' });
const checkbox = (name: RegExp) => screen.getByRole('checkbox', { name, hidden: true });

beforeEach(() => vi.resetAllMocks());

describe('plantillas de informe', () => {
  it('se crea con un nombre y sus medidas; sin alguno de los dos no se puede guardar', async () => {
    const user = await open([]);
    expect(screen.getByText('Aún no hay ninguna plantilla.')).toBeTruthy();
    await user.type(screen.getByLabelText('Nombre'), ' Revisión ');
    expect(save()).toBeDisabled();
    await user.click(checkbox(/Pulso/));
    api.add.mockResolvedValue({ id: 'bbbbbbbb', name: 'Revisión', measures: ['pulse'] });
    await user.click(save());
    expect(api.add).toHaveBeenCalledWith({ name: 'Revisión', measures: ['pulse'] });
    expect(await screen.findByRole('button', { name: 'Editar Revisión' })).toBeTruthy();
    expect(screen.getByText('1 medida · Constantes')).toBeTruthy();
    // El formulario se queda abierto y vacío, para crear otra.
    expect(screen.getByLabelText('Nombre')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Constantes' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('«Cancelar» sale al escribir o al editar, y deja el formulario vacío', async () => {
    const user = await open();
    const cancel = () => screen.queryByRole('button', { name: 'Cancelar' });
    expect(cancel()).toBeNull();
    await user.type(screen.getByLabelText('Nombre'), 'Revisión');
    await user.click(cancel()!);
    expect(screen.getByLabelText('Nombre')).toHaveValue('');
    expect(cancel()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Editar Corazón' }));
    expect(screen.getByRole('heading', { name: 'Editar «Corazón»' })).toBeTruthy();
    await user.click(cancel()!);
    expect(screen.getByRole('heading', { name: 'Nueva plantilla' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar Corazón' })).toHaveFocus();
  });

  it('al borrar la que se está editando, el formulario queda vacío', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Editar Corazón' }));
    api.remove.mockResolvedValue(undefined);
    await user.click(screen.getByRole('button', { name: 'Borrar Corazón' }));
    await user.click(screen.getByRole('button', { name: 'Borrar' }));
    expect(await screen.findByRole('heading', { name: 'Nueva plantilla' })).toBeTruthy();
    expect(screen.getByLabelText('Nombre')).toHaveValue('');
  });

  it('con el máximo de plantillas no hay formulario nuevo, pero se pueden editar', async () => {
    api.list.mockResolvedValue(Array.from({ length: 20 }, (_, i) => ({ ...HEART, id: `id${i}`, name: `Plantilla ${i}` })));
    const { user } = renderWithIntl(
      <ProfileProvider profile={rosa} profiles={[rosa]}>
        <ReportTemplatesProvider><ReportsSettings /></ReportTemplatesProvider>
      </ProfileProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Editar Plantilla 3' }));
    expect(screen.getByLabelText('Nombre')).toHaveValue('Plantilla 3');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Nombre')).toBeNull();
  });

  it('al editarla se conservan las medidas que el perfil ya no lleva', async () => {
    const user = await open([{ ...HEART, measures: ['pulse', 'glucose'] }]);
    await user.click(screen.getByRole('button', { name: 'Editar Corazón' }));
    expect(screen.getByText(/El perfil ya no lleva esto.*Glucosa/)).toBeTruthy();
    await user.click(checkbox(/Peso/));
    api.update.mockResolvedValue({ ...HEART, measures: ['pulse', 'glucose', 'weight'] });
    await user.click(save());
    expect(api.update).toHaveBeenCalledWith(HEART.id, { name: 'Corazón', measures: ['pulse', 'glucose', 'weight'] });
  });

  it('un grupo se marca y se quita entero; al buscar, solo lo encontrado', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /^Constantes/ }));
    const vitals = screen.getByRole('group', { name: 'Constantes' });
    await user.click(within(vitals).getByRole('button', { name: 'Seleccionar todas: Constantes' }));
    expect(screen.getByRole('button', { name: /^Constantes ?2 de 2$/ })).toBeTruthy();
    await user.click(within(vitals).getByRole('button', { name: 'Quitar todas: Constantes' }));
    // Sin ninguna marcada, no hay contador.
    expect(screen.getByRole('button', { name: 'Constantes' })).toBeTruthy();

    await user.type(screen.getByLabelText('Buscar una medida'), 'PULSO');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Seleccionar todas: Constantes' }));
    expect(screen.getByRole('button', { name: /^Constantes ?1 de 2$/ })).toBeTruthy();
    await user.type(screen.getByLabelText('Buscar una medida'), 'zzz');
    expect(screen.getByText('Ninguna medida se llama así.')).toBeTruthy();
  });

  it('las de análisis van por apartados', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /^Análisis/ }));
    expect(within(screen.getByRole('group', { name: 'Hormonas y marcadores' })).getByRole('checkbox', { name: /CA/ })).toBeTruthy();
  });

  it('avisa de los cambios sin guardar, y pregunta antes de abrir otra', async () => {
    const onDirtyChange = vi.fn();
    const user = await open([HEART, SUGAR], undefined, onDirtyChange);
    await user.click(screen.getByRole('button', { name: 'Editar Corazón' }));
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    await user.type(screen.getByLabelText('Nombre'), ' 2');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByRole('button', { name: 'Editar Azúcar' }));
    await user.click(await screen.findByRole('button', { name: 'Seguir' }));
    expect(screen.getByLabelText('Nombre')).toHaveValue('Corazón 2');
    await user.click(screen.getByRole('button', { name: 'Editar Azúcar' }));
    await user.click(await screen.findByRole('button', { name: 'Salir' }));
    expect(screen.getByLabelText('Nombre')).toHaveValue('Azúcar');
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });

  it('borrar pide confirmación; si falla, sigue en la lista', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Borrar Corazón' }));
    expect(screen.getByText('¿Borrar «Corazón»?')).toBeTruthy();
    api.remove.mockRejectedValueOnce(new ApiError('ERROR', 500));
    await user.click(screen.getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    api.remove.mockResolvedValue(undefined);
    await user.click(screen.getByRole('button', { name: 'Borrar Corazón' }));
    await user.click(screen.getByRole('button', { name: 'Borrar' }));
    await waitFor(() => expect(screen.getByText('Aún no hay ninguna plantilla.')).toBeTruthy());
  });

  it('si otra persona la ha borrado, lo escrito se queda y se guarda como nueva', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Editar Corazón' }));
    await user.type(screen.getByLabelText('Nombre'), ' 2');
    api.update.mockRejectedValue(new ApiError('REPORT_NOT_FOUND', 404));
    await user.click(save());
    await waitFor(() => expect(screen.getByText('Aún no hay ninguna plantilla.')).toBeTruthy());
    api.add.mockResolvedValue({ ...HEART, id: 'cccccccc', name: 'Corazón 2' });
    await user.click(save());
    expect(api.add).toHaveBeenCalledWith({ name: 'Corazón 2', measures: ['pulse', 'spo2'] });
  });

  it('si no se pueden cargar lo dice, y no deja crear', async () => {
    api.list.mockRejectedValue(new Error('red'));
    renderWithIntl(
      <ProfileProvider profile={rosa} profiles={[rosa]}>
        <ReportTemplatesProvider><ReportsSettings /></ReportTemplatesProvider>
      </ProfileProvider>,
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByLabelText('Nombre')).toBeNull();
  });
});
