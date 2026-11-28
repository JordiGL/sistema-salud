import { useCallback, useSyncExternalStore } from 'react';
import { useIsMobile } from './useMediaQuery';

export type ViewMode = 'grid' | 'table';

const KEY = 'vitalai-history-view';
const EVENT = 'vitalai-history-view-changed';

const read = (): ViewMode | null => {
  const value = localStorage.getItem(KEY);
  return value === 'grid' || value === 'table' ? value : null;
};

/**
 * Vista del historial (tarjetas o tabla). Se recuerda en el dispositivo; si nunca se ha
 * elegido, en móvil empieza con tarjetas (la tabla obliga a desplazarse) y en escritorio con tabla.
 */
export function useViewMode(): [ViewMode, (mode: ViewMode) => void] {
  const isMobile = useIsMobile();
  const stored = useSyncExternalStore(
    (onChange) => {
      window.addEventListener(EVENT, onChange);
      window.addEventListener('storage', onChange);
      return () => {
        window.removeEventListener(EVENT, onChange);
        window.removeEventListener('storage', onChange);
      };
    },
    read,
    () => null,
  );

  const setMode = useCallback((mode: ViewMode) => {
    localStorage.setItem(KEY, mode);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return [stored ?? (isMobile ? 'grid' : 'table'), setMode];
}
