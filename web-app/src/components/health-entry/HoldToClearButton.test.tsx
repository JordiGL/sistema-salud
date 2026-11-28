// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { HoldToClearButton } from './HoldToClearButton';

afterEach(() => vi.useRealTimers());

describe('HoldToClearButton', () => {
  it('limpia solo si se mantiene pulsado hasta el final', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<HoldToClearButton title="Limpiar" durationMs={300} onComplete={onComplete} />);
    const button = screen.getByRole('button', { name: 'Limpiar' });

    // Pulsación corta: no limpia.
    fireEvent.mouseDown(button);
    act(() => vi.advanceTimersByTime(100));
    fireEvent.mouseUp(button);
    act(() => vi.advanceTimersByTime(500));
    expect(onComplete).not.toHaveBeenCalled();

    // Pulsación completa: limpia una vez.
    fireEvent.mouseDown(button);
    act(() => vi.advanceTimersByTime(400));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('se cancela al sacar el ratón del botón', () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    render(<HoldToClearButton title="Limpiar" durationMs={300} onComplete={onComplete} />);
    const button = screen.getByRole('button', { name: 'Limpiar' });

    fireEvent.mouseDown(button);
    act(() => vi.advanceTimersByTime(150));
    fireEvent.mouseLeave(button);
    act(() => vi.advanceTimersByTime(500));
    expect(onComplete).not.toHaveBeenCalled();
  });
});
