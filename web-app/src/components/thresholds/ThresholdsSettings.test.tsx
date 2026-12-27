// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { ThresholdsSettings } from './ThresholdsSettings';
import { ThresholdsProvider } from './ThresholdsContext';
import { thresholdsApi, ApiError } from '@/lib/api';
import { DEFAULT_THRESHOLDS, ThresholdConfig } from '@/types/thresholds';
import { toast } from 'sonner';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, thresholdsApi: {
      get: vi.fn(),
      update: vi.fn(),
      getUpdatedAt: vi.fn().mockResolvedValue({ updatedAt: '2026-11-20T10:00:00Z' }),
    } };
});

// Radix usa el puntero y el desplazamiento, que jsdom no trae.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.scrollIntoView = () => {};

const update = vi.mocked(thresholdsApi.update);

const renderSettings = (initial: ThresholdConfig = DEFAULT_THRESHOLDS, onDirtyChange?: (dirty: boolean) => void) =>
  renderWithIntl(
    <ThresholdsProvider initialThresholds={initial} metrics={[]}>
      <ThresholdsSettings onDirtyChange={onDirtyChange} />
    </ThresholdsProvider>,
  );

const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(() => vi.clearAllMocks());

describe('ThresholdsSettings', () => {
  it('muestra los valores actuales; vacío = sin límite', () => {
    renderSettings();
    expect(field('Pulso · Aviso · Si es mayor que')).toHaveValue(100);
    expect(field('Pulso · Alerta · Si es menor que')).toHaveValue(45);
    expect(field('Tensión sistólica · Aviso · Si es menor que')).toHaveValue(null);
  });

  it('Guardar solo se activa cuando hay cambios', async () => {
    const { user } = renderSettings();
    const save = screen.getByRole('button', { name: /Guardar/ });
    expect(save).toBeDisabled();

    await user.clear(field('Pulso · Aviso · Si es mayor que'));
    await user.type(field('Pulso · Aviso · Si es mayor que'), '90');
    expect(save).toBeEnabled();
  });

  it('guarda los umbrales editados', async () => {
    update.mockImplementation(async config => config);
    const { user } = renderSettings();

    await user.clear(field('Pulso · Aviso · Si es mayor que'));
    await user.type(field('Pulso · Aviso · Si es mayor que'), '90');
    await user.clear(field('Tensión sistólica · Alerta · Si es mayor que'));
    await user.click(screen.getByRole('button', { name: /Guardar/ }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const sent = update.mock.calls[0][0];
    expect(sent.pulse.warning.max).toBe(90);
    expect(sent.systolic.danger.max).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Umbrales guardados');
    expect(screen.getByRole('button', { name: /Guardar/ })).toBeDisabled();
  });

  it('muestra el motivo si la API rechaza los valores', async () => {
    update.mockRejectedValue(
      new ApiError('pulse: el mínimo debe ser menor que el máximo', 400, { code: 'minAboveMax', metric: 'pulse' }),
    );
    const { user } = renderSettings();

    await user.clear(field('Pulso · Aviso · Si es menor que'));
    await user.type(field('Pulso · Aviso · Si es menor que'), '150');
    await user.click(screen.getByRole('button', { name: /Guardar/ }));

    // Traducido en la web a partir del código, con el nombre de la medida.
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Pulso: el mínimo debe ser menor que el máximo.'));
  });

  it('"Valores por defecto" restaura los límites de fábrica', async () => {
    const custom = structuredClone(DEFAULT_THRESHOLDS);
    custom.spo2.warning.min = 90;
    const { user } = renderSettings(custom);
    expect(field('Oxígeno (SpO2) · Aviso · Si es menor que')).toHaveValue(90);

    await user.click(screen.getByRole('button', { name: /Valores por defecto/ }));
    expect(field('Oxígeno (SpO2) · Aviso · Si es menor que')).toHaveValue(95);
  });

  it('«Sin avisos» apaga los de la medida; elegir un tipo antes de guardar recupera sus límites', async () => {
    update.mockImplementation(async config => config);
    const { user } = renderSettings();
    const choose = async (name: string) => {
      await user.click(screen.getByLabelText('Pulso · Tipo de aviso'));
      await user.click(await screen.findByRole('option', { name }));
    };
    await choose('Sin avisos');
    expect(screen.queryByLabelText('Pulso · Aviso · Si es mayor que')).toBeNull();
    expect(screen.getByRole('button', { name: /^Pulso.*Sin avisos/ })).toBeTruthy();

    await choose('Mayor o menor');
    expect(field('Pulso · Aviso · Si es mayor que')).toHaveValue(100);

    await choose('Sin avisos');
    await user.click(screen.getByRole('button', { name: /Guardar/ }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const none = { min: null, max: null };
    expect(update.mock.calls[0][0].pulse).toMatchObject({ type: null, warning: none, danger: none });
  });

  it('muestra la fecha de la última modificación', async () => {
    renderSettings();
    expect(await screen.findByText(/Última modificación: 20\/11\/26/)).toBeInTheDocument();
  });

  it('avisa de los cambios sin guardar', async () => {
    const onDirtyChange = vi.fn();
    const { user } = renderSettings(DEFAULT_THRESHOLDS, onDirtyChange);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    await user.clear(field('Pulso · Aviso · Si es mayor que'));
    await user.type(field('Pulso · Aviso · Si es mayor que'), '110');
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });
});
