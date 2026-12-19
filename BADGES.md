# Badges (etiquetas y contadores)

Consultar **siempre** antes de poner o cambiar una etiqueta o un contador, también en maquetas y artifacts.

## La forma

La del contador de registros: esquinas poco redondeadas, borde fino y texto pequeño en negrita.
**Nunca redondos del todo** (`rounded-full`).

Usar siempre `Badge` (`web-app/src/components/ui/badge.tsx`):

| Caso | Tono |
|---|---|
| Contador | `tone="primary"` |
| Contexto, lugar, tipo de evento, resumen | `neutral` (de serie) |
| Aviso o alerta | `Badge` con el color del estado en texto, fondo y borde (ver `StatusChip`) |

No cambiarles con clases el radio, el relleno, el borde ni el tamaño de letra.

## Lo que no es un badge

Los botones, los filtros que se pueden pulsar y los selectores (`Segmented`): ver [BOTONES.md](BOTONES.md)
y [SELECTORES.md](SELECTORES.md). Los puntos de color sin texto tampoco.
