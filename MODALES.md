# Cómo hacer un modal

Consultar **siempre** antes de crear o cambiar una ventana. Todas deben verse igual.
Para los botones, además, [BOTONES.md](BOTONES.md).

## Confirmar algo o pedir un dato: `ConfirmDialog`

[confirm-dialog.tsx](web-app/src/components/ui/confirm-dialog.tsx). **No montar un `Dialog` a mano** para esto.

| Parte | Regla |
|---|---|
| Icono | Siempre, `size={22}`, en `icon` (el componente pone el recuadro, con las esquinas de los botones y el fondo y borde de las tarjetas del formulario; en las destructivas el icono va en rojo) |
| Título | Qué se va a hacer; si es una pregunta, con el nombre de lo afectado |
| `description` | **Solo si avisa de una consecuencia** que conviene leer antes de confirmar (se borra, no se puede deshacer, se pierden cambios, deja de tener acceso). Nada que explique lo evidente |
| Cuerpo (`children`) | Detalle o campos |
| Botones | «Cancelar» y un verbo corto: una palabra si basta, porque el título ya dice qué («Generar», «Quitar», «Borrar»; no «Generar informe» ni «Aceptar»). Al final del contenido, a la derecha y uno al lado del otro; si no cabe, se llega desplazando |
| Sin confirmar | Si la ventana solo espera (medir con un aparato), solo «Cancelar»: nada de un botón apagado. El de confirmar aparece cuando hay algo que hacer («Repetir») |
| Solo mostrar algo | (una nota, el valor de un aparato) También `ConfirmDialog`, sin `confirmLabel`: el único botón es «Cerrar» |
| `destructive` | Solo si se borra o se quita algo |

- **Con campos:** `asForm`, y `autoFocus` en el primer campo. Enter confirma. Si además del campo hay algo que
  elegir, sin foco en pantallas táctiles (`useIsTouch` y `noAutoFocus`): el teclado taparía el resto al abrir.
- **Formularios largos:** `wide` si hay varias columnas y `noAutoFocus` para que no salga el teclado al
  abrir en el móvil. Si no cabe, el contenido y los botones se desplazan juntos; el título queda fijo.
  Ejemplo: [EditMetricModal.tsx](web-app/src/components/modals/EditMetricModal.tsx).
- **Mientras trabaja:** `confirmDisabled` y el icono cambia a `Loader2` girando.
- No repetir en la etiqueta de un campo lo que ya dice la descripción: etiqueta `sr-only` y `placeholder`.
- Se cierra con Escape, con la X y con «atrás» (ya viene hecho).

Ejemplo: activar la huella en [PasskeySettings.tsx](web-app/src/components/account/PasskeySettings.tsx).

## Lista de opciones que se guardan al momento

Como [ModulesDialog.tsx](web-app/src/components/account/ModulesDialog.tsx):
`DialogContent` con `max-w-md p-0 gap-0` (y `aria-describedby={undefined}` si no lleva descripción), cabecera con `p-4` y borde, pie con `p-4`, filas separadas con
`divide-y` y un `Switch` por fila.
Si no cabe, el título queda fijo y la lista se desplaza con el botón debajo: `flex max-h-[calc(100dvh-2rem)]
flex-col overflow-hidden` en `DialogContent` y un `div` con `min-h-0 overflow-y-auto` que envuelve la lista y el pie.

## Elegir entre opciones en el móvil: hoja desde abajo

Como [ProfileSheet.tsx](web-app/src/components/profiles/ProfileSheet.tsx): `Sheet` con
`side="bottom"`, título arriba, una tarjeta separada por opción (mínimo 64 px), la elegida con borde
de color y ✓. Margen abajo. Al elegir se cierra. El botón que la abre lleva ⇅ (`ChevronsUpDown`), no ▾.

## Que quepa en el móvil

Ninguna ventana es más alta que la pantalla: si no cabe, se desplaza. Los botones no se quedan fijos
encima del contenido: van al final y se llega a ellos desplazando.

## Textos

En `messages/es.json` y `ca.json`, los dos.
