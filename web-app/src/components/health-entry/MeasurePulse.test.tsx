// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { fakeBand } from '@/test/fake-band';
import { MeasurePulse } from './MeasurePulse';

afterEach(() => {
  vi.useRealTimers();
  delete (navigator as { bluetooth?: unknown }).bluetooth;
});

async function open(onResult = vi.fn()) {
  const band = fakeBand();
  Object.defineProperty(navigator, 'bluetooth', { value: band.bluetooth, configurable: true });
  vi.useFakeTimers();
  renderWithIntl(<MeasurePulse onResult={onResult} />);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Medir con Bluetooth' })));
  const seconds = async (n: number, send?: () => void) => {
    for (let i = 0; i < n; i++) {
      await act(async () => {
        send?.();
        await vi.advanceTimersByTimeAsync(1000);
      });
    }
  };
  return { band, seconds, onResult };
}

describe('MeasurePulse', () => {
  it('sin Bluetooth no sale el botón', () => {
    renderWithIntl(<MeasurePulse onResult={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a los 30 segundos de buena señal entrega la mediana y desconecta', async () => {
    const { band, seconds, onResult } = await open();
    await seconds(29, () => band.send(0x06, 72));
    expect(onResult).not.toHaveBeenCalled();
    await seconds(1, () => band.send(0x06, 180));
    expect(onResult).toHaveBeenCalledWith({ value: 72, name: 'H6M 123' });
    expect(band.disconnect).toHaveBeenCalled();
  });

  it('las lecturas sin contacto no cuentan y se avisa', async () => {
    const { band, seconds, onResult } = await open();
    await seconds(40, () => band.send(0x04, 87));
    expect(screen.getByRole('status')).toHaveTextContent('Ajusta el dispositivo');
    expect(onResult).not.toHaveBeenCalled();
  });

  it('cancelar desconecta sin entregar nada', async () => {
    const { band, seconds, onResult } = await open();
    await seconds(5, () => band.send(0x00, 72));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancelar' })));
    await seconds(40);
    expect(band.disconnect).toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
  });

  it('si se pierde la conexión se puede reintentar', async () => {
    const { band, seconds } = await open();
    await seconds(3, () => band.send(0x00, 72));
    await act(async () => band.drop());
    expect(screen.getByRole('status')).toHaveTextContent('Se ha perdido la conexión');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Repetir' })));
    await seconds(1, () => band.send(0x00, 75));
    expect(screen.getByTestId('live-pulse')).toHaveTextContent('75');
  });
});
