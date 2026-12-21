// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { EventEntryForm } from './EventEntryForm';
import { metricApi } from '@/lib/api';
import { toast } from 'sonner';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, metricApi: { ...actual.metricApi, createEvent: vi.fn() } };
});

const createEvent = vi.mocked(metricApi.createEvent);

beforeEach(() => vi.clearAllMocks());

describe('EventEntryForm', () => {
  it('ofrece los 7 tipos de evento, sin «Otro»', async () => {
    const { user } = renderWithIntl(<EventEntryForm onSuccess={vi.fn()} />);
    await user.click(screen.getByRole('combobox'));
    expect(screen.getAllByRole('option')).toHaveLength(7);
    expect(screen.queryByRole('option', { name: 'Otro' })).toBeNull();
  });

  it('envía tipo, notas y la fecha y hora unidas', async () => {
    createEvent.mockResolvedValue({ id: 'e1', date: '', createdAt: '', type: 'IMAGING' });
    const onSuccess = vi.fn();
    const { user, container } = renderWithIntl(<EventEntryForm onSuccess={onSuccess} />);

    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'Pruebas de Imagen' }));

    const date = container.querySelector<HTMLInputElement>('input[type="date"]')!;
    const time = container.querySelector<HTMLInputElement>('input[type="time"]')!;
    await user.clear(date);
    await user.type(date, '2026-11-20');
    await user.clear(time);
    await user.type(time, '09:15');
    await user.type(screen.getByRole('textbox'), 'TAC de control');
    await user.click(screen.getByRole('button', { name: 'Guardar Evento' }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent).toHaveBeenCalledWith({
      clientId: expect.any(String),
      type: 'IMAGING',
      notes: 'TAC de control',
      // 09:15 en Madrid (noviembre, UTC+1), sea cual sea la zona del navegador.
      date: '2026-11-20T08:15:00.000Z',
    });
    expect(toast.success).toHaveBeenCalledWith('Evento registrado correctamente');
    expect(onSuccess).toHaveBeenCalled();
  });

  it('no envía un evento sin tipo', async () => {
    const { user } = renderWithIntl(<EventEntryForm onSuccess={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Guardar Evento' }));
    expect(await screen.findByText('Selecciona un tipo')).toBeInTheDocument();
    expect(createEvent).not.toHaveBeenCalled();
  });
});
