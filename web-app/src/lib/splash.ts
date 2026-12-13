import { useSyncExternalStore } from 'react';

/** Si la pantalla de inicio ya ha terminado: hasta entonces no se pide la huella. */
let done = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function markSplashDone(): void {
  done = true;
  listeners.forEach((listener) => listener());
}

export function useSplashDone(): boolean {
  return useSyncExternalStore(subscribe, () => done, () => false);
}
