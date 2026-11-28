import { useState } from 'react';

/** Muestra una lista por partes: las primeras `pageSize` y "mostrar más" añade otras tantas. */
export function usePagedList<T>(items: T[], pageSize = 50) {
  const [count, setCount] = useState(pageSize);
  return {
    visible: items.slice(0, count),
    remaining: Math.max(0, items.length - count),
    showMore: () => setCount((c) => c + pageSize),
  };
}
