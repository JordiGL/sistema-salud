import { useSyncExternalStore } from 'react';

/**
 * Grupos de columnas desplegados en «Registros», recordados en este dispositivo.
 * `null` = aún no se ha tocado ninguno.
 */
const KEY = 'vitalai:open-groups';
const listeners = new Set<() => void>();
let current: string[] | null | undefined;

function read(): string[] | null {
  if (current !== undefined) return current;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown;
    current = Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : null;
  } catch {
    current = null;
  }
  return current;
}

export function setOpenGroups(next: string[]) {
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

export function useOpenGroups() {
  return [useSyncExternalStore(subscribe, read, () => null), setOpenGroups] as const;
}
