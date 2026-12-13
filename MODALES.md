# Cómo hacer un modal

Consultar **siempre** antes de crear o cambiar una ventana. Todas deben verse igual.

## Confirmar algo o pedir un dato: `ConfirmDialog`

[confirm-dialog.tsx](web-app/src/components/ui/confirm-dialog.tsx). **No montar un `Dialog` a mano** para esto.

| Parte | Regla |
|---|---|
| Icono | Siempre, `size={22}`, en `icon` (el componente pone el recuadro, con las esquinas de los botones y el fondo y borde de las tarjetas del formulario; en las destructivas el icono va en rojo) |
| Título | Qué se va a hacer; si es una pregunta, con el nombre de lo afectado |
| `description` | Una o dos frases con la consecuencia |
| Cuerpo (`children`) | Detalle o campos |
| Botones | «Cancelar» y un verbo concreto («Quitar huella», no «Aceptar») |
| `destructive` | Solo si se borra o se quita algo |

- **Con campos:** `asForm`, y `autoFocus` en el primer campo. Enter confirma.
- **Formularios largos:** `wide` si hay varias columnas y `noAutoFocus` para que no salga el teclado al
  abrir en el móvil. El cuerpo se desplaza solo; los botones quedan siempre a la vista.
  Ejemplo: [EditMetricModal.tsx](web-app/src/components/modals/EditMetricModal.tsx).
- **Mientras trabaja:** `confirmDisabled` y el icono cambia a `Loader2` girando.
- No repetir en la etiqueta de un campo lo que ya dice la descripción: etiqueta `sr-only` y `placeholder`.
- Se cierra con Escape, con la X y con «atrás» (ya viene hecho).

Ejemplo: activar la huella en [PasskeySettings.tsx](web-app/src/components/account/PasskeySettings.tsx).

## Lista de opciones que se guardan al momento

Como [ModulesDialog.tsx](web-app/src/components/account/ModulesDialog.tsx):
`DialogContent` con `max-w-md p-0 gap-0`, cabecera y pie con `p-4` y borde, filas separadas con
`divide-y` y un `Switch` por fila.
Para que en el móvil la lista se desplace con la cabecera y el pie fijos: `flex max-h-[calc(100dvh-2rem)]
flex-col overflow-hidden` en `DialogContent` y `min-h-0 overflow-y-auto` en la lista.

## Elegir entre opciones en el móvil: hoja desde abajo

Como [ProfileSheet.tsx](web-app/src/components/profiles/ProfileSheet.tsx): `Sheet` con
`side="bottom"`, título arriba, una tarjeta separada por opción (mínimo 64 px), la elegida con borde
de color y ✓. Margen abajo. Al elegir se cierra. El botón que la abre lleva ⇅ (`ChevronsUpDown`), no ▾.

## Que quepa en el móvil

Ninguna ventana es más alta que la pantalla: si no cabe, `DialogContent` se desplaza. Pero lo bueno es
que los botones queden siempre a la vista: por eso, mejor `ConfirmDialog` o una lista como la de arriba.

## Textos

En `messages/es.json` y `ca.json`, los dos.
