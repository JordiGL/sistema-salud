import { useState } from 'react';

export const PAGE_SIZE = 50;

/** Muestra una lista por partes: las primeras `pageSize` y "mostrar más" añade otras tantas. */
export function usePagedList<T>(items: T[], pageSize = PAGE_SIZE) {
  const [count, setCount] = useState(pageSize);
  return {
    visible: items.slice(0, count),
    remaining: Math.max(0, items.length - count),
    showMore: () => setCount((c) => c + pageSize),
  };
}
