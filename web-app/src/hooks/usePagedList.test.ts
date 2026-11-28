// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePagedList } from './usePagedList';

describe('usePagedList', () => {
  it('muestra por partes y "mostrar más" añade otra página', () => {
    const items = Array.from({ length: 120 }, (_, i) => i);
    const { result } = renderHook(() => usePagedList(items, 50));
    expect(result.current.visible).toHaveLength(50);
    expect(result.current.remaining).toBe(70);

    act(() => result.current.showMore());
    expect(result.current.visible).toHaveLength(100);

    act(() => result.current.showMore());
    expect(result.current.visible).toHaveLength(120);
    expect(result.current.remaining).toBe(0);
  });
});
