import { flushSync } from 'react-dom';

/**
 * Aplica un cambio en la pantalla fundiendo lo que había con lo nuevo (View Transitions). Sin
 * soporte del navegador, o con «reducir movimiento», se aplica al instante. Ver MEJORAS-19.
 */
export function withViewTransition(apply: () => void): void {
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    apply();
    return;
  }
  // `flushSync`: React tiene que haber pintado lo nuevo cuando la función termina.
  document.startViewTransition(() => flushSync(apply));
}
