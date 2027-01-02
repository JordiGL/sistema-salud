# Campos de texto y número (inputs)

Consultar **siempre** antes de poner o cambiar un campo.

## La regla

El ancho lo marca **lo que se va a escribir**, no el hueco que queda. Un número de tres cifras no ocupa una fila entera.

| Qué se escribe | Ancho |
|---|---|
| Un número (límite, ajuste) | `w-40` como mucho |
| Varios números en fila | `flex flex-wrap gap-4 [&>*]:w-40` |
| Una medida en un registro | según sus cifras: ver [Medidas](#medidas-de-un-registro) |
| Unidad o código corto | `w-20` a `w-40` |
| Fecha y hora, juntas | `grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]`: la fecha necesita más, y a medias sale cortada en el móvil |
| Nombre, correo, búsqueda, nota | el ancho de su columna |

## Medidas de un registro

En [MetricFields.tsx](web-app/src/components/health-entry/MetricFields.tsx), para «Nuevo registro» y «Editar». En el móvil ocupan su columna; con sitio (`@xl`), lo justo:

| Medida | Ancho | Con botón Bluetooth |
|---|---|---|
| Hasta tres cifras o un decimal (pulso, SpO₂, glucosa, temperatura) | `@xl:w-16` | `@xl:w-24` |
| Tensión | `@xl:w-24` | `@xl:w-32` |
| Peso, composición corporal y medidas propias | `@xl:w-20` | — |
| Análisis, en filas | `w-20` | — |

- **Leer con un dispositivo:** el botón va **dentro del campo**, pegado a su borde derecho, con `DeviceAction` ([DeviceAction.tsx](web-app/src/components/health-entry/DeviceAction.tsx)). Nunca suelto al lado. Sin Bluetooth en el navegador no sale, y el campo vuelve a su ancho.
- **La unidad** va detrás del nombre, pequeña y en gris, sin paréntesis: `UnitText`.

## Etiquetas y textos

Nada en mayúsculas (`uppercase`), salvo las siglas: cuestan más de leer y estropean las unidades («mg/dL», «SpO₂»).

| Qué | Cómo |
|---|---|
| Etiqueta de un campo | `FormLabel` o `Label`, sin clases: 14 px y del color del texto |
| Título de un apartado, si no es una etiqueta | `LABEL_TEXT` ([label.tsx](web-app/src/components/ui/label.tsx)) |
| Rótulo pequeño junto a un dato (mínimo y máximo, gráficas) | `text-xs font-medium text-muted-foreground` |
| Texto de dentro de un campo vacío | El gris de serie, nunca más tenue: no se leería. Si es un valor de ejemplo que parece un dato («120/80»), además en cursiva: `INPUT_PLACEHOLDER` |

## Además

- Contraseña: siempre con el ojo para ver lo escrito: `PasswordInput` ([password-input.tsx](web-app/src/components/ui/password-input.tsx)); con un campo propio, `Reveal`.
- En un formulario de filas («Ejemplos», «Nombre»…), el nombre va a la izquierda y el campo a la derecha; en estrecho, encima. Como en [CustomMeasuresSettings.tsx](web-app/src/components/settings/CustomMeasuresSettings.tsx).
- Alto: `h-9` en filtros y formularios compactos; el de serie (40 px) en el resto. En la misma fila, todos igual.
- Texto de 16 px en el móvil (`text-base md:text-sm`): con menos, el iPhone hace zoom al tocar.
- Los numéricos, sin flechas, y con `inputMode="decimal"` o `"numeric"`.
- Siempre con etiqueta visible o `aria-label`.

## Antes de darlo por hecho

Mirarlo a 360 px y en ancho de ordenador: ningún campo mucho más ancho que su contenido, ni cortado.

Ver también [SELECTORES.md](SELECTORES.md) y [BOTONES.md](BOTONES.md).
