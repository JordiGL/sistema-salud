// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { MetricEntryForm } from './MetricEntryForm';
import { metricApi, ApiError } from '@/lib/api';
import { getPending } from '@/lib/offline-queue';
import { toast } from 'sonner';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, metricApi: { ...actual.metricApi, create: vi.fn() } };
});

const create = vi.mocked(metricApi.create);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('MetricEntryForm', () => {
  it('guarda los valores convertidos a número y limpia el formulario', async () => {
    create.mockResolvedValue({ id: '1', createdAt: '' });
    const onSuccess = vi.fn();
    const { user } = renderWithIntl(<MetricEntryForm onSuccess={onSuccess} />);

    await user.type(screen.getByPlaceholderText('120/80'), '125/80');
    await user.type(screen.getByPlaceholderText('80'), '72');
    await user.type(screen.getByPlaceholderText('98'), '97');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0]).toMatchObject({ bloodPressure: '125/80', pulse: 72, spo2: 97 });
    expect(onSuccess).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Registro guardado correctamente');
    expect(screen.getByPlaceholderText('120/80')).toHaveValue('');
  });

  it('no envía una tensión con formato incorrecto', async () => {
    const { user } = renderWithIntl(<MetricEntryForm onSuccess={vi.fn()} />);

    await user.type(screen.getByPlaceholderText('120/80'), '120-80');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText(/Formato inválido/)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('no envía una sistólica menor que la diastólica', async () => {
    const { user } = renderWithIntl(<MetricEntryForm onSuccess={vi.fn()} />);

    await user.type(screen.getByPlaceholderText('120/80'), '70/90');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText(/sistólica debe ser mayor/)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('sin ninguna medición avisa en general y el aviso se va al escribir un valor', async () => {
    const { user } = renderWithIntl(<MetricEntryForm onSuccess={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Indica al menos una medición');
    expect(screen.getByPlaceholderText('120/80')).not.toHaveAttribute('aria-invalid', 'true');
    expect(create).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText('80'), '70');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sin conexión, guarda el registro en el dispositivo con la hora actual', async () => {
    create.mockRejectedValue(new ApiError('Failed to fetch', 0));
    const onSuccess = vi.fn();
    const { user } = renderWithIntl(<MetricEntryForm onSuccess={onSuccess} />);

    await user.type(screen.getByPlaceholderText('80'), '70');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(getPending()).toHaveLength(1));
    const [item] = getPending();
    if (item.kind !== 'metric') throw new Error('Se esperaba un registro');
    expect(item.data).toMatchObject({ pulse: 70 });
    expect(item.data.createdAt).toEqual(expect.any(String));
    // El reintento lleva el mismo identificador que el primer envío.
    expect(item.data.clientId).toEqual(expect.any(String));
    expect(item.data.clientId).toBe(create.mock.calls[0][0].clientId);
    expect(toast.info).toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('avisa si la sesión ha caducado', async () => {
    create.mockRejectedValue(new ApiError('UNAUTHORIZED', 401));
    const { user } = renderWithIntl(<MetricEntryForm onSuccess={vi.fn()} />);

    await user.type(screen.getByPlaceholderText('80'), '70');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(getPending()).toHaveLength(0);
  });
});
