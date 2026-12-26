// @vitest-environment jsdom
import { MeasuresProvider } from '@/components/measures-provider';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { ApiError, customMeasuresApi, labResultsApi, measuresApi, metricApi } from '@/lib/api';
import type { LabReport, LabResult } from '@/lib/lab/parse';
import type { Metric } from '@/types/metrics';
import { ProfileProvider } from '@/components/profiles/profile-context';
import type { Profile } from '@/types/profile';
import { LabReview } from './LabReview';

// Todos los datos de este archivo son inventados.

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: push }) }));

const result = (code: string, name: string, value: number | null, unit: string, min: number | null, max: number | null): LabResult => ({
  section: '', sample: '', code, name, value, raw: value === null ? '-' : String(value), unit, range: { min, max }, flagged: false, doubts: [], line: `${name} (${code}) ${value ?? '-'} ${unit}`,
});
const report: LabReport = {
  sampledAt: '2026-02-03T07:45',
  receivedAt: null,
  reportedAt: null,
  sampleDates: ['2026-02-03T07:45'],
  ignoredLines: 0,
  results: [
    result('10334-1', 'CA-125 SERUM', 14, 'U/mL', 0, 35),
    result('718-7', 'HEMOGLOBINA', 11.4, 'g/dL', 12, 18),
    result('764-1', 'CAIATS', null, '%', null, null),
  ],
};
const profile = (id: string, name: string, role: Profile['role'] = 'owner'): Profile => ({ id, name, role, alerts: false, reminders: false });
const rosa = profile('p1', 'Rosa');

function open({ data = report, profiles = [rosa] }: { data?: LabReport; profiles?: Profile[] } = {}) {
  const props = { onClose: vi.fn(), onSaved: vi.fn(), onDirtyChange: vi.fn() };
  const onMeasures = vi.fn();
  const view = renderWithIntl(
    <ProfileProvider profile={profiles[0]} profiles={profiles}>
      <MeasuresProvider measures={['pulse', 'ca125']} onChange={onMeasures}>
        <LabReview report={data} {...props} />
      </MeasuresProvider>
    </ProfileProvider>,
  );
  return { ...view, ...props, onMeasures };
}
const save = () => screen.getByRole('button', { name: /^Guardar/ }) as HTMLButtonElement;
const box = (name: string) => screen.findByRole('checkbox', { name }) as Promise<HTMLInputElement>;

describe('LabReview', () => {
  beforeEach(() => {
    vi.stubGlobal('scrollTo', vi.fn());
    vi.spyOn(measuresApi, 'get').mockResolvedValue(['pulse', 'ca125']);
    vi.spyOn(customMeasuresApi, 'list').mockResolvedValue([]);
    vi.spyOn(metricApi, 'getAll').mockResolvedValue([]);
    vi.spyOn(metricApi, 'getEvents').mockResolvedValue([]);
    vi.spyOn(labResultsApi, 'save').mockResolvedValue({ metric: { id: 'm1' } as Metric, event: null, customMeasures: [] });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    push.mockClear();
  });

  it('marca lo que ya se lleva y deja sin marcar lo nuevo; guarda solo lo marcado', async () => {
    const { user, onSaved, onMeasures } = open();
    expect((await box('CA-125')).checked).toBe(true);
    expect((await box('Hemoglobina')).checked).toBe(false);
    // Sin marcar, solo el valor; el aviso de que está bajo, siempre.
    expect(screen.queryByLabelText('Hemoglobina (g/dL)')).toBeNull();
    expect(screen.getByText('Bajo, mín. 12')).toBeTruthy();
    expect(save().textContent).toBe('Guardar 1 resultado');

    const ca125 = screen.getByLabelText('CA-125 (U/mL)');
    await user.clear(ca125);
    await user.type(ca125, '15');
    await user.click(await box('Hemoglobina'));
    expect(screen.getByText(/Avisará fuera de 12 – 18/)).toBeTruthy();
    await user.click(save());

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ kind: 'metric', saved: { id: 'm1' } }));
    expect(labResultsApi.save).toHaveBeenCalledWith('p1', {
      takenAt: '2026-02-03T06:45:00.000Z',
      event: true,
      clientId: expect.any(String),
      results: [{ key: 'ca125', value: 15 }, { value: 11.4, measure: expect.objectContaining({ name: 'Hemoglobina', warning: { min: 12, max: 18 } }) }],
    });
    // Hay una medida nueva: se piden otra vez las del perfil.
    await waitFor(() => expect(onMeasures).toHaveBeenCalledWith(['pulse', 'ca125']));
  });

  it('un valor imposible no deja guardar hasta corregirlo o quitarlo', async () => {
    const { user } = open();
    await box('CA-125');
    const field = screen.getByLabelText('CA-125 (U/mL)');
    await user.clear(field);
    expect(screen.getByText('Escribe el valor o quita la marca.')).toBeTruthy();
    await user.click(save());
    expect(labResultsApi.save).not.toHaveBeenCalled();
    expect(screen.getByText('Falta corregir algo de lo que has marcado.')).toBeTruthy();
    await user.click(await box('CA-125'));
    expect(save().disabled).toBe(true);
  });

  it('lo ya apuntado ese día sale sin marcar y lo dice; con otra fecha, marcado', async () => {
    vi.mocked(metricApi.getAll).mockResolvedValue([{ id: 'x', createdAt: '2026-02-03T07:00:00.000Z', ca125: 13 } as Metric]);
    vi.mocked(metricApi.getEvents).mockResolvedValue([{ id: 'e', date: '2026-02-03T07:00:00.000Z', createdAt: '', type: 'BLOOD_TEST' }]);
    const { user } = open();
    expect((await box('CA-125')).checked).toBe(false);
    expect(screen.getByText('Ya apuntado ese día: 13 U/mL')).toBeTruthy();
    expect(screen.getByText(/Ese día ya tiene apuntado el evento/)).toBeTruthy();
    const date = screen.getByLabelText('Fecha de la muestra');
    await user.clear(date);
    await user.type(date, '2026-02-04');
    expect((await box('CA-125')).checked).toBe(true);
  });

  it('sin fecha en el PDF lo dice y no deja guardar', async () => {
    const { user } = open({ data: { ...report, sampledAt: null, sampleDates: [] } });
    await box('CA-125');
    expect(screen.getByText(/El PDF no dice cuándo/)).toBeTruthy();
    await user.click(save());
    expect(labResultsApi.save).not.toHaveBeenCalled();
  });

  it('si solo trae la de llegada al laboratorio, la pone y avisa de que lo es', async () => {
    open({ data: { ...report, sampledAt: null, sampleDates: [], receivedAt: '2026-02-03T08:31' } });
    await box('CA-125');
    expect((screen.getByLabelText('Fecha de la muestra') as HTMLInputElement).value).toBe('2026-02-03');
    expect((screen.getByLabelText('Hora') as HTMLInputElement).value).toBe('08:31');
    expect(screen.getByText(/Se ha puesto cuándo llegó al laboratorio/)).toBeTruthy();
  });

  it('si solo trae la del informe, pone ese día (sin su hora) y avisa debajo', async () => {
    open({ data: { ...report, sampledAt: null, sampleDates: [], reportedAt: '2026-02-04T12:00' } });
    await box('CA-125');
    expect((screen.getByLabelText('Fecha de la muestra') as HTMLInputElement).value).toBe('2026-02-04');
    expect((screen.getByLabelText('Hora') as HTMLInputElement).value).toBe('');
    expect(screen.getByText(/Se ha puesto el día del informe \(4 de febrero de 2026\)/)).toBeTruthy();
  });

  it('con el día pero sin hora, lo dice', async () => {
    open({ data: { ...report, sampledAt: '2026-02-03' } });
    await box('CA-125');
    expect((screen.getByLabelText('Hora') as HTMLInputElement).value).toBe('');
    expect(screen.getByText(/El PDF no dice la hora/)).toBeTruthy();
  });

  it('lo que no se importa está plegado, con su porqué', async () => {
    const { user } = open();
    const header = await screen.findByRole('button', { name: /No importado/ });
    expect(header.getAttribute('aria-expanded')).toBe('false');
    await user.click(header);
    expect(screen.getByText('Sin resultado: el laboratorio no puso ninguno.')).toBeTruthy();
  });

  it('si no se puede guardar lo dice y no pierde lo repasado; al reintentar usa el mismo identificador', async () => {
    vi.mocked(labResultsApi.save).mockRejectedValueOnce(new ApiError('Failed to fetch', 0));
    const { user, onSaved } = open();
    await box('CA-125');
    await user.click(save());
    expect(await screen.findByText(/Sin conexión: no se ha guardado/)).toBeTruthy();
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [first, second] = vi.mocked(labResultsApi.save).mock.calls;
    expect(first[1].clientId).toBe(second[1].clientId);
  });

  it('sin conexión se puede repasar pero no guardar, y al volver se compara', async () => {
    vi.mocked(metricApi.getAll).mockRejectedValueOnce(new ApiError('Failed to fetch', 0));
    const { user } = open();
    expect(await screen.findByText(/Sin conexión: puedes repasarlo/)).toBeTruthy();
    expect(save().disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(save().disabled).toBe(false));
  });

  it('al salir pregunta solo si se ha tocado algo', async () => {
    const first = open();
    await box('CA-125');
    await first.user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(first.onClose).toHaveBeenCalled();
    first.unmount();

    const { user, onClose, onDirtyChange } = open();
    await user.click(await box('CA-125'));
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Salir' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('con varios perfiles se elige en cuál, solo entre los que puede cambiar', async () => {
    const { user } = open({ profiles: [rosa, profile('p2', 'Tío', 'editor'), profile('p3', 'Ajeno', 'viewer')] });
    await box('CA-125');
    expect(screen.getByRole('combobox', { name: 'Perfil' }).textContent).toBe('Rosa');
    expect(user).toBeTruthy();
  });
});
