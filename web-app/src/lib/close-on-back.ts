import { useEffect, useRef } from 'react';

/**
 * «Atrás» (el botón del navegador o el gesto del móvil) cierra primero lo que está abierto
 * encima —el menú, una ventana— y no cambia la pantalla de debajo.
 *
 * Al abrirse, cada capa añade una entrada al historial con la misma dirección y una marca;
 * «atrás» la quita y cierra la capa de más arriba. Si se cierra de otra forma (la X, tocar
 * fuera, un botón), esa entrada se quita para que no se acumulen.
 */
export const LAYER_KEY = 'vitalaiLayer';

/** Marca en sessionStorage: tras cambiar de perfil desde el menú del móvil, el menú se vuelve a abrir. */
export const KEEP_MENU_KEY = 'vitalai-menu-open';

interface Layer {
  id: number;
  close: () => void;
}
const stack: Layer[] = [];
let nextId = 1;
// Cuántos «popstate» provocamos nosotros al quitar la entrada de una capa ya cerrada.
let ignorePops = 0;
let listening = false;

function onPop() {
  if (ignorePops > 0) {
    ignorePops -= 1;
    return;
  }
  stack.pop()?.close();
}

export function useCloseOnBack(open: boolean, onClose: () => void, enabled = true) {
  // Siempre la última función de cierre, sin volver a montar la capa al cambiar.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open || !enabled) return;
    const id = nextId++;
    if (!listening) {
      window.addEventListener('popstate', onPop);
      listening = true;
    }
    window.history.pushState({ ...window.history.state, [LAYER_KEY]: id }, '');
    stack.push({ id, close: () => close.current() });

    return () => {
      const at = stack.findIndex((layer) => layer.id === id);
      // Ya no está en la pila: se cerró con «atrás» y la entrada ya se quitó.
      if (at < 0) return;
      stack.splice(at, 1);
      // Cerrada de otra forma: se quita su entrada, si sigue siendo la actual. Si la pantalla
      // ya cambió (se eligió algo del menú), la entrada pasó a ser la de esa pantalla.
      if (window.history.state?.[LAYER_KEY] === id) {
        ignorePops += 1;
        window.history.back();
      }
    };
  }, [open, enabled]);
}
