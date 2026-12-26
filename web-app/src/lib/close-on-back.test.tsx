// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { useCloseOnBack } from './close-on-back';

function Layer({ open, onClose }: { open: boolean; onClose: () => void }) {
  useCloseOnBack(open, onClose);
  return null;
}

// Hace de Next: también escucha los cambios del historial en `window`.
const next = vi.fn();

describe('useCloseOnBack', () => {
  afterEach(() => {
    window.removeEventListener('popstate', next);
    next.mockClear();
  });

  it('cerrar una ventana quita su entrada del historial sin que Next se entere', async () => {
    window.addEventListener('popstate', next);
    const before = window.history.state;
    const view = render(<Layer open onClose={vi.fn()} />);
    expect(window.history.state).toHaveProperty('vitalaiLayer');
    view.rerender(<Layer open={false} onClose={vi.fn()} />);
    await waitFor(() => expect(window.history.state).toEqual(before));
    expect(next).not.toHaveBeenCalled();
  });

  it('«atrás» cierra la ventana y, sin ninguna abierta, vuelve a ser cosa de Next', async () => {
    window.addEventListener('popstate', next);
    window.history.pushState(null, '', '?seccion=ajustes');
    const onClose = vi.fn();
    render(<Layer open onClose={onClose} />);
    window.history.back();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(next).not.toHaveBeenCalled();
    window.history.back();
    await waitFor(() => expect(next).toHaveBeenCalledOnce());
  });
});
