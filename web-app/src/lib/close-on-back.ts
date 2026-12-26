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

interface Layer {
  id: number;
  /** La dirección al abrirse. */
  href: string;
  close: () => void;
}
const stack: Layer[] = [];
let nextId = 1;
// Los «popstate» que provocamos nosotros al quitar la entrada de una capa ya cerrada: su dirección.
const ignorePops: string[] = [];
let listening = false;

function onPop(event: PopStateEvent) {
  const own = ignorePops.shift();
  const layer = own === undefined ? stack.pop() : undefined;
  // La dirección no cambia: Next no tiene nada que restaurar y no se entera. Si lo hiciera con
  // datos nuevos aún llegando (`router.refresh`), recargaría la página entera y se perdería lo escrito.
  if (window.location.href === (own ?? layer?.href)) event.stopImmediatePropagation();
  layer?.close();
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
      // En captura: antes que Next, que también lo escucha en `window`.
      window.addEventListener('popstate', onPop, true);
      listening = true;
    }
    window.history.pushState({ ...window.history.state, [LAYER_KEY]: id }, '');
    stack.push({ id, href: window.location.href, close: () => close.current() });

    return () => {
      const at = stack.findIndex((layer) => layer.id === id);
      // Ya no está en la pila: se cerró con «atrás» y la entrada ya se quitó.
      if (at < 0) return;
      stack.splice(at, 1);
      // Cerrada de otra forma: se quita su entrada, si sigue siendo la actual. Si la pantalla
      // ya cambió (se eligió algo del menú), la entrada pasó a ser la de esa pantalla.
      if (window.history.state?.[LAYER_KEY] === id) {
        ignorePops.push(window.location.href);
        window.history.back();
      }
    };
  }, [open, enabled]);
}
