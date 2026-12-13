# Animaciones

Cómo se anima la web. Consultar antes de añadir o cambiar una animación o transición. El porqué está en [MEJORAS-19.md](MEJORAS-19.md).

La idea: que se note qué ha cambiado, sin hacer esperar.

## Duraciones

| Tipo | Duración | Para |
|---|---|---|
| Rápida | 150 ms | colores y respuesta al tocar |
| Normal | 200 ms | aparecer, desplegar, cambiar de pestaña o de pantalla, ventanas |
| Hoja | 300 ms | menú del móvil y hoja de perfiles |

Al entrar, `ease-out`; al salir, `ease-in`.

Excepción: el resaltado de algo recién creado dura 1,5 s, para que dé tiempo a verlo.

**Cuidado con Tailwind:** en algo que entra y sale según su estado (`data-[state=open]:animate-in`), la duración también va con el estado (`data-[state=open]:duration-200`). Un `duration-200` suelto se ignora.

## Qué usar

| Para | Usar |
|---|---|
| Algo que aparece | `animate-in fade-in duration-200` |
| Plegar y desplegar | `<Collapse open={…}>` (`ui/collapse.tsx`). El contenido sigue montado; plegado queda inerte. El relleno va dentro, no en él |
| Elegir una opción entre pocas | `<Segmented>` (`ui/segmented.tsx`): el indicador se desliza |
| Cambiar de pantalla o de apariencia | `withViewTransition(() => …)` (`lib/view-transition.ts`) |
| Algo recién creado en una lista | `markAdded(id)` y `useItemMotion(id)` o `<MotionItem>` (`lib/item-motion.ts`) |
| Quitar algo de una lista | `markLeaving(id, quitar)`: funde y después llama a `quitar` |
| Guardado correcto | `useSavedFlash` y `saved` en `SaveButton` |
| Contraseña incorrecta | clase `shake` |
| Botón que se pulsa | `Button` ya se encoge; en un `<button>` suelto, `active:scale-[0.97]` |

## Ventanas

Para que se cierren con animación tienen que seguir montadas: nada de `{elemento && <Modal isOpen />}` ni `if (!isOpen) return null`. Usar `useModalTarget` (`hooks/useModalTarget.ts`), que conserva el dato mientras la ventana sale. Ver también [MODALES.md](MODALES.md).

## Movimiento reducido

Con «reducir movimiento» en el sistema, todo cambia al instante (regla global en `globals.css`), salvo los spinners. Lo que se haga desde JavaScript (como `withViewTransition` o `markLeaving`) tiene que comprobarlo.

Los e2e se ejecutan con movimiento reducido. El que necesite animaciones usa `test.use({ contextOptions: { reducedMotion: 'no-preference' } })`.

## Lo que no se anima

- Las líneas de las gráficas: por rendimiento en el móvil.
- Números que suben contando, parallax o deslizamientos entre pantallas.
- No se añaden librerías de animación: se hace con CSS y View Transitions.
