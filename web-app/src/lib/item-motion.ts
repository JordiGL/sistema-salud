import { useSyncExternalStore } from 'react';

/**
 * Qué elementos de las listas acaban de llegar o se están yendo, para animarlos. Las clases
 * (`item-added`, `item-leaving`) están en globals.css. Ver MEJORAS-19.
 */
const added = new Set<string>();
const leaving = new Set<string>();
const listeners = new Set<() => void>();

/** Lo que dura el resaltado de algo recién creado. */
export const ADDED_MS = 1500;
/** Lo que tarda en irse: espera a que se cierre la ventana y se funde. */
export const LEAVING_MS = 400;

const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function markAdded(id: string): void {
  added.add(id);
  emit();
  setTimeout(() => {
    added.delete(id);
    emit();
  }, ADDED_MS);
}

/** Funde el elemento y después llama a `remove`, que es quien lo quita de la lista. */
export function markLeaving(id: string, remove: () => void): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    remove();
    return;
  }
  leaving.add(id);
  emit();
  setTimeout(() => {
    remove();
    // Se olvida más tarde: quitarlo puede tardar (hay que volver a pedir la lista).
    setTimeout(() => {
      leaving.delete(id);
      emit();
    }, 3000);
  }, LEAVING_MS);
}

export const itemMotion = (id: string): '' | 'item-added' | 'item-leaving' =>
  leaving.has(id) ? 'item-leaving' : added.has(id) ? 'item-added' : '';

/** La clase de animación de un elemento de una lista. */
export function useItemMotion(id: string) {
  return useSyncExternalStore(subscribe, () => itemMotion(id), () => '' as const);
}

/** Hay algo recién creado (para el pulso del contador). */
export function useHasAdded() {
  return useSyncExternalStore(subscribe, () => added.size > 0, () => false);
}
