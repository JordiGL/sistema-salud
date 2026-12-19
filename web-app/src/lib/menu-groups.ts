import { useSyncExternalStore } from 'react';

/**
 * Grupos plegados del menú lateral, recordados en este dispositivo. Se guardan los
 * plegados: de entrada se ven todas las pantallas.
 */
const KEY = 'vitalai:closed-menu-groups';
const NONE: string[] = [];
const listeners = new Set<() => void>();
let current: string[] | null = null;

function read(): string[] {
  if (current) return current;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    current = Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : NONE;
  } catch {
    current = NONE;
  }
  return current;
}

export function setClosedMenuGroups(next: string[]) {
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

export function useClosedMenuGroups() {
  return [useSyncExternalStore(subscribe, read, () => NONE), setClosedMenuGroups] as const;
}
