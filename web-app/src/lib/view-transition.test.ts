// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { withViewTransition } from './view-transition';

const motion = (reduced: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
const support = (start: unknown) => Object.defineProperty(document, 'startViewTransition', { configurable: true, value: start });

afterEach(() => {
  vi.unstubAllGlobals();
  support(undefined);
});

describe('withViewTransition', () => {
  it('sin soporte del navegador aplica el cambio directamente', () => {
    motion(false);
    support(undefined);
    const apply = vi.fn();
    withViewTransition(apply);
    expect(apply).toHaveBeenCalledOnce();
  });

  it('con movimiento reducido no usa la transición', () => {
    motion(true);
    const start = vi.fn();
    support(start);
    const apply = vi.fn();
    withViewTransition(apply);
    expect(start).not.toHaveBeenCalled();
    expect(apply).toHaveBeenCalledOnce();
  });

  it('con soporte, el cambio se aplica dentro de la transición', () => {
    motion(false);
    const start = vi.fn((update: () => void) => update());
    support(start);
    const apply = vi.fn();
    withViewTransition(apply);
    expect(start).toHaveBeenCalledOnce();
    expect(apply).toHaveBeenCalledOnce();
  });
});
