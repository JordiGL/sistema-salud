import { useSyncExternalStore } from 'react';

/** Pantallas estrechas (móvil): por debajo del punto "md" de Tailwind. */
export const MOBILE_QUERY = '(max-width: 767px)';

/**
 * true si se cumple la media query. En el servidor (y al hidratar) devuelve `serverValue`,
 * y después se ajusta sin errores de hidratación.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

export const useIsMobile = () => useMediaQuery(MOBILE_QUERY);
