// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ADDED_MS, LEAVING_MS, itemMotion, markAdded, markLeaving } from './item-motion';

const motion = (reduced: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: reduced }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('item-motion', () => {
  it('lo nuevo se resalta un rato', () => {
    markAdded('a');
    expect(itemMotion('a')).toBe('item-added');
    vi.advanceTimersByTime(ADDED_MS);
    expect(itemMotion('a')).toBe('');
  });

  it('lo borrado se funde antes de quitarlo', () => {
    motion(false);
    const remove = vi.fn();
    markLeaving('b', remove);
    expect(itemMotion('b')).toBe('item-leaving');
    expect(remove).not.toHaveBeenCalled();
    vi.advanceTimersByTime(LEAVING_MS);
    expect(remove).toHaveBeenCalledOnce();
  });

  it('con movimiento reducido se quita al momento', () => {
    motion(true);
    const remove = vi.fn();
    markLeaving('c', remove);
    expect(remove).toHaveBeenCalledOnce();
    expect(itemMotion('c')).toBe('');
  });
});
