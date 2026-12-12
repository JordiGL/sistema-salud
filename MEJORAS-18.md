# Mejoras — decimoctava revisión: elegir perfil en el móvil

Objetivo: en el móvil, cambiar de perfil sin pasar por el menú lateral. Ahora mismo el menú hace un pequeño salto al cambiar. No hace falta migración.

---

## 1. El problema

En el móvil, el selector de perfil está dentro del menú lateral. Al elegir otro perfil:
1. La pantalla se vuelve a montar entera con el perfil nuevo. Es a propósito, para que nunca se mezclen datos de dos personas.
2. El menú se cierra con ella, y un apaño (`KEEP_MENU_KEY` y el `instant` del `Sheet`) lo vuelve a abrir al momento. Ese reabrir es el **pequeño salto** que se ve.

Además, el menú es para **navegar** (Registros, gráficas, Ajustes), mientras que el perfil dice **de quién son los datos**. Mezclarlos confunde.

## 2. La propuesta: el perfil, en la cabecera

**Cómo se ve.**
- En la cabecera del móvil, ya sale el nombre del perfil abierto cuando hay más de uno. Va a la derecha del título, como un botón más, con **⇅** para que se vea que se puede tocar (no ▾: la hoja sale desde abajo).
- Al tocarlo sube una **hoja desde abajo** («Elegir perfil»), como las de las apps del móvil:
  - Una fila por perfil: el nombre, el papel de la cuenta en él (Propietario, Editor o Lector) y una ✓ en el que está abierto.
  - Filas altas (al menos 48 px), fáciles de tocar con el pulgar.
  - Si hay muchos perfiles, la lista se desplaza dentro de la hoja.
- Al elegir uno, la hoja se cierra y se abre ese perfil, en la misma pantalla en la que se estaba (como ahora). Si ese perfil no la tiene, se abre Registros.
- Tocar el que ya está abierto solo cierra la hoja.

**«Atrás».**
- Con la hoja abierta, «atrás» la cierra sin cambiar nada (como el resto de ventanas).
- Después de cambiar de perfil, «atrás» vuelve al perfil anterior (como ahora).

**Lo que cambia en el resto.**
- **Menú lateral en el móvil:** solo navegación, sin el selector.
- **Ordenador:** sin cambios. La barra lateral siempre está visible y su desplegable funciona bien.
- **Con un solo perfil:** no sale ni el nombre ni la flecha, como ahora.
- **Se quita el apaño** de reabrir el menú (`KEEP_MENU_KEY`, el `instant` del `Sheet` y su código en `ProfileSwitcher` y `Dashboard`).

**Dónde.**
- Web: componente nuevo `components/profiles/ProfileSheet.tsx`, que usa el `Sheet` que ya existe con `side="bottom"`.
- La lógica de cambiar de perfil (qué parámetros de la dirección se mantienen) sale de `ProfileSwitcher` a una función compartida, para que el desplegable del ordenador y la hoja del móvil hagan exactamente lo mismo.
- `Dashboard.tsx` (el botón de la cabecera abre la hoja), `Sidebar.tsx` (el selector solo en el ordenador) y `close-on-back.ts`.
- Textos en `es.json` y `ca.json`; los papeles ya están traducidos (`Family.roles`).

**Tests.**
- Unitario: la función compartida mantiene la pantalla y la pestaña de Ajustes y cambia el perfil.
- e2e, en el móvil (sustituye al test actual «en el móvil, con varios perfiles…»):
  - el nombre de la cabecera abre la hoja, que marca el perfil abierto;
  - elegir otro cierra la hoja y cambia de perfil, y el menú no se abre;
  - «atrás» con la hoja abierta la cierra sin cambiar;
  - «atrás» tras cambiar vuelve al perfil anterior;
  - el menú lateral del móvil ya no tiene selector.

## 3. Documentación

- `MODALES.md`: añadir «Elegir entre opciones en el móvil: hoja desde abajo», con este caso como ejemplo.

---

## Decisiones

1. **En el menú lateral del móvil, ¿se sigue viendo qué perfil está abierto?** → **Elegida la A.**
   - **A (recomendada):** no. Ya se ve en la cabecera, justo al lado del botón del menú.
   - B: sí, como texto, sin poder cambiarlo desde ahí.

## Fases

1. ✅ **Hoja de perfiles en la cabecera y quitar el selector del menú del móvil**, con la función compartida y sin el apaño (punto 2).
2. ✅ **Tests y documentación** (puntos 2 y 3).
