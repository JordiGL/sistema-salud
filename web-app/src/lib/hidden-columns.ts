import { useSyncExternalStore } from 'react';

/**
 * Columnas del historial que se han ocultado, recordadas en este dispositivo.
 * Las comparten el botón de la cabecera y la tabla.
 */
const KEY = 'vitalai:hidden-columns';
const NONE: string[] = [];
const listeners = new Set<() => void>();
let current: string[] | null = null;

function read(): string[] {
  if (current) return current;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    current = Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : NONE;
  } catch {
    current = NONE; // Sin almacenamiento, todas visibles.
  }
  return current;
}

export function setHiddenColumns(next: string[]) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // No se recuerda.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHiddenColumns() {
  return [useSyncExternalStore(subscribe, read, () => NONE), setHiddenColumns] as const;
}
