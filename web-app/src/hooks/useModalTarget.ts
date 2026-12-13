import { useState } from 'react';

/**
 * Sobre qué actúa una ventana. Al cerrarla se conserva el dato: así la ventana sigue montada
 * mientras hace su animación de salida, en lugar de desaparecer de golpe.
 */
export function useModalTarget<T>() {
  const [state, setState] = useState<{ target: T | null; isOpen: boolean }>({ target: null, isOpen: false });
  return {
    ...state,
    show: (target: T) => setState({ target, isOpen: true }),
    close: () => setState((current) => ({ ...current, isOpen: false })),
  };
}
