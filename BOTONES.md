# Botones

Consultar **siempre** antes de poner o cambiar un botón, también dentro de una ventana, una hoja o un menú.

## Las dos reglas

1. **A la derecha.** En el ordenador y en el móvil.
2. **Del tamaño de su texto.** Nunca `w-full`, tampoco en el móvil.

## Cómo

| Caso | Usar |
|---|---|
| Final de un formulario, ventana u hoja | `flex justify-end gap-2`: primero el secundario (`variant="outline"`), después el principal |
| Ventana (`Dialog`) | `DialogFooter`, que ya los deja a la derecha |
| Botón de una tarjeta de Ajustes | la propiedad `action` de `SettingsCard`; si va debajo del contenido, `flex justify-end` |
| Si no caben en una línea | `flex-wrap justify-end`: bajan de línea y siguen a la derecha |

**Tamaño:** el de serie de `Button` (40 px de alto). `size="sm"` (36 px) dentro de un menú o junto a un campo pequeño.
No agrandarlos con `h-…`, `px-…` ni `flex-1`.

## Lo que no es un botón de acción

Estas cosas ocupan todo el ancho porque son filas o controles, no acciones: las opciones de una lista
o de un menú, las cabeceras plegables y los selectores de varias opciones (`Segmented`).

## Antes de darlo por hecho

Mirarlo en pantalla a 360 px y en ancho de ordenador: el borde derecho del botón coincide con el del
contenido y no hay ninguno estirado.

Ver también [MODALES.md](MODALES.md) para los textos y el orden en las ventanas.
