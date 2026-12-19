# Campos de texto y número (inputs)

Consultar **siempre** antes de poner o cambiar un campo.

## La regla

El ancho lo marca **lo que se va a escribir**, no el hueco que queda. Un número de tres cifras no ocupa una fila entera.

| Qué se escribe | Ancho |
|---|---|
| Un número (medida, decimales, límite) | `w-40` como mucho |
| Varios números en fila | `flex flex-wrap gap-4 [&>*]:w-40` (como en «Nuevo registro») |
| Unidad o código corto | `w-20` a `w-40` |
| Fecha y hora | la mitad de una columna del formulario, no más |
| Nombre, correo, búsqueda, nota | el ancho de su columna |

## Además

- En un formulario de filas («Ejemplos», «Nombre»…), el nombre va a la izquierda y el campo a la derecha; en estrecho, encima. Como en [CustomMeasuresSettings.tsx](web-app/src/components/settings/CustomMeasuresSettings.tsx).
- Alto: `h-9` en filtros y formularios compactos; el de serie (40 px) en el resto. En la misma fila, todos igual.
- Texto de 16 px en el móvil (`text-base md:text-sm`): con menos, el iPhone hace zoom al tocar.
- Los numéricos, sin flechas, y con `inputMode="decimal"` o `"numeric"`.
- Siempre con etiqueta visible o `aria-label`.

## Antes de darlo por hecho

Mirarlo a 360 px y en ancho de ordenador: ningún campo mucho más ancho que su contenido, ni cortado.

Ver también [SELECTORES.md](SELECTORES.md) y [BOTONES.md](BOTONES.md).
