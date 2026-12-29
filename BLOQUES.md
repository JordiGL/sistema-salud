# Bloques (tarjetas)

Consultar **siempre** antes de agrupar contenido en una pantalla. Un contenido con varias partes va en
bloques, nunca en filas seguidas separadas solo por líneas: se ve emborronado.

## Dos niveles

| Nivel | Clases | Para |
|---|---|---|
| Bloque | `rounded-2xl border border-border p-4`, **sin fondo propio** (el de la pantalla) | Una cosa: una medida, un ajuste |
| Bloque interior | `rounded-lg border border-border bg-muted/30 px-4 py-3` | Cada parte de esa cosa: cada tipo de aviso |

No hay un tercer nivel. Lo único que puede ir en un recuadro dentro de un bloque interior es **algo que
se copia** (un código, una orden) con su botón: `CopyBox`
([CopyBox.tsx](web-app/src/components/devices/CopyBox.tsx)), con la explicación encima.

## Cabecera del bloque

Icono en `rounded-lg bg-primary/10 p-2 text-primary` (18 px), título en `font-semibold` y, debajo, la
explicación. En Ajustes, usar `SettingsCard`
([settings-card.tsx](web-app/src/components/settings/settings-card.tsx)).

El bloque interior lleva su título en `text-sm font-semibold`.

## Bloques plegables

- La cabecera entera es un botón con `aria-expanded`, una flecha que gira y un [badge](BADGES.md) con el
  resumen. En el móvil, el badge va debajo del nombre.
- Se despliega con `Collapse` (ver [ANIMACIONES.md](ANIMACIONES.md)).

## En dos columnas

Cada columna va por su cuenta: un bloque plegado no deja hueco al lado de uno desplegado. En el móvil,
una sola columna en el orden de la lista. Modelo:
[ThresholdsSettings.tsx](web-app/src/components/thresholds/ThresholdsSettings.tsx).

## Antes de darlo por hecho

Mirarlo a 360 px y en ancho de ordenador, con los bloques plegados y desplegados: nada cortado, sin
huecos y con la misma separación entre ellos.

Ver también [BOTONES.md](BOTONES.md), [INPUTS.md](INPUTS.md) y [SELECTORES.md](SELECTORES.md).
