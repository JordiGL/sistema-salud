// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useViewMode } from './useViewMode';

describe('useViewMode', () => {
  afterEach(() => localStorage.clear());

  it('en escritorio empieza con la tabla y recuerda la elección', () => {
    const { result } = renderHook(() => useViewMode());
    expect(result.current[0]).toBe('table');

    act(() => result.current[1]('grid'));
    expect(result.current[0]).toBe('grid');
    expect(localStorage.getItem('vitalai-history-view')).toBe('grid');

    // Otra pantalla (o una recarga) lee la misma elección.
    expect(renderHook(() => useViewMode()).result.current[0]).toBe('grid');
  });
});
