# Selectores (desplegables)

Consultar **siempre** antes de poner o cambiar un desplegable.

## La regla

El ancho lo marca **la opción más larga**, no el hueco que queda. Nunca a todo el ancho de una tarjeta ancha.

| Caso | Ancho |
|---|---|
| Opciones cortas en un formulario | `w-44` a `w-52`, con `max-w-full` |
| Contexto y lugar de pesaje en «Nuevo registro» | `w-44` en ancho (`@xl:w-44`); a lo ancho solo cuando se apila en el móvil |
| Varios filtros en una barra | `min-w-[170px]` cada uno, y se reparten la fila (`HistoryFiltersBar`) |

## Cuál usar

| Para | Usar |
|---|---|
| Elegir una entre pocas (2 a 4) | `Segmented`, no un desplegable |
| Elegir una de una lista | `Select` |
| Elegir en el móvil algo con explicación | hoja desde abajo (ver [MODALES.md](MODALES.md)) |
| Marcar varias | en el ordenador, menú con ✓; en el móvil, hoja desde abajo ([ColumnChooser.tsx](web-app/src/components/health-history/ColumnChooser.tsx)) |

## Los márgenes

A la izquierda del texto, poco (`pl-2`, también en las opciones: la ✓ va a la derecha): así el desplegable puede ser más corto. Ya vienen en `Select`.

## La flecha

Siempre con **8 px a su derecha** (como `p-2`): ni pegada al borde ni separada de más.

- `Select` ya lo trae: no cambiarle el relleno de la derecha.
- Un `<select>` del navegador lo toma de `globals.css`. No usar su flecha propia.

## Vaciarlo

| Si no elegir… | Usar |
|---|---|
| solo deja el campo vacío (la plantilla del informe) | `ClearableSelect` ([clearable-select.tsx](web-app/src/components/ui/clearable-select.tsx)): su nombre en gris y una **×** cuando hay algo elegido. Nada de una opción «Ninguna» |
| es una decisión con consecuencias (el tipo de aviso) | una opción más de la lista que diga lo que pasa: «Sin avisos». Sin × |

## Además

- Alto igual que los campos de al lado.
- Siempre con etiqueta visible o `aria-label`.
- El texto de la opción elegida no se corta, salvo los nombres largos que escribe cada uno.

## Antes de darlo por hecho

Mirarlo a 360 px y en ancho de ordenador.

Ver también [INPUTS.md](INPUTS.md) y [BOTONES.md](BOTONES.md).
