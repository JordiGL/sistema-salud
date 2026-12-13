# Mejoras — decimonovena revisión: animaciones y transiciones

Objetivo: que la app se sienta más fluida. Las cosas no deben aparecer, desaparecer ni cambiar de golpe, pero tampoco hacer esperar. Es solo la web: no hace falta migración ni tocar la API.

---

## 0. Lo que ya hay

- **Ventanas y hojas:** los modales y el menú del móvil ya entran y salen con animación (`tailwindcss-animate`, en `dialog.tsx` y `sheet.tsx`).
- **Cambio de tema:** funde toda la página (View Transitions, en `theme-provider.tsx`).
- **Algunos fundidos al aparecer:** Registros, las gráficas, el login y Umbrales.

**Problemas**

- **Duraciones dispares:** van de 75 a 700 ms. El menú del móvil tarda 500 ms en abrirse y se nota lento. Algunos fundidos de 700 ms parecen carga.
- **Cambios de golpe:**
  - plegar y desplegar «Nuevo registro»;
  - los filtros del historial;
  - las pestañas de Ajustes;
  - el cambio entre tabla y tarjetas;
  - el cambio de color, tono y fondo;
  - el cambio de perfil, en el que toda la pantalla se vuelve a montar.
- **Lo que se añade o se borra no se nota:** un registro nuevo aparece en la lista sin ninguna señal y uno borrado desaparece sin más.
- **Sin movimiento reducido general:** no se respeta la opción del sistema «reducir movimiento», salvo en la pantalla de inicio y en el cambio de tema.
- **Gráficas:** la animación de las líneas está desactivada a propósito, por rendimiento en el móvil (MEJORAS-9). **Se queda así.**

## 1. La base: duraciones y movimiento reducido

**Tres duraciones para toda la app:**

| Tipo | Duración | Para |
|---|---|---|
| Rápida | 150 ms | colores al pasar o pulsar, respuesta al tocar |
| Normal | 200 ms | aparecer y desaparecer, desplegar, cambiar de pestaña o de pantalla |
| Hoja | 300 ms | menú del móvil, hoja de perfiles |

- Al entrar, se frena al final (`ease-out`); al salir, se acelera (`ease-in`). Así se ve rápido sin ser brusco.
- Los fundidos de 500 y 700 ms pasan a 200 ms. Las hojas se abren en 300 ms, en vez de 500.

**Movimiento reducido.**
- Una regla global en `globals.css`: con «reducir movimiento» activado en el sistema, todo cambia al instante.
- Se salvan los spinners, porque dicen que algo está en marcha.

**Tests.**
- Los e2e se ejecutan con movimiento reducido (`reducedMotion: 'reduce'` en `playwright.config.ts`). Así las animaciones no los hacen fallar por esperar a medias, y de paso se comprueba que la regla funciona.

**Dónde.** `globals.css`, `ui/sheet.tsx`, `ui/dialog.tsx`, los archivos con `duration-500` o `duration-700`, y `playwright.config.ts`.

## 2. Respuesta al tocar

- Los botones se encogen un poco al pulsarlos (`active:scale-[0.97]`, 150 ms). En el móvil confirma el toque antes de que pase nada.
- Lo mismo en los elementos del menú y en las opciones de los selectores.
- No se aplica a los campos ni a las filas de la tabla.

**Dónde.** `ui/button.tsx` (afecta a todos los botones) y `Sidebar.tsx`.

## 3. Desplegar y plegar

- **«Nuevo registro»:**
  - el cuerpo crece y se encoge en vez de saltar;
  - la flecha gira en vez de cambiarse por otra;
  - los dos formularios siguen montados, como ahora, para no perder lo escrito.
- **Filtros del historial:** se despliegan bajo la cabecera, en lugar de aparecer de golpe y empujar la lista.

**Cómo.**
- Un componente compartido `ui/collapse.tsx`, que anima la altura con `grid-template-rows` (de `0fr` a `1fr`). Funciona solo con CSS y sin medir alturas.
- Cerrado, lleva `inert`: lo plegado no recibe el foco ni lo leen los lectores de pantalla.

**Dónde.** `ui/collapse.tsx` (nuevo), `HealthDataForm.tsx` y `HistoryBody.tsx`.

## 4. Selectores con indicador que se desliza

En los selectores de opciones, el fondo de la opción elegida **se desliza** hasta la nueva, en vez de saltar:
- Medición / Evento;
- los periodos de las gráficas;
- tabla / tarjetas;
- idioma, tema y tono en Apariencia.

**Cómo.** Ahora cada uno está hecho a su manera. Se unifican en un componente `ui/segmented.tsx` (ver decisión 1).
- Las opciones van en columnas iguales y el indicador se mueve con `translateX`, solo con CSS.
- Para el teclado y los lectores de pantalla, sigue siendo un grupo de botones con `aria-pressed`, como ahora.

**Dónde.** `ui/segmented.tsx` (nuevo), `HealthDataForm.tsx`, `ChartFilters.tsx` y `segment.ts`, `Dashboard.tsx` y `AppearanceSettings.tsx`.

Las pestañas de Ajustes no entran en este cambio. Tienen anchos distintos y en el móvil se desplazan, así que el indicador tendría que medir cada pestaña con JavaScript.

## 5. Cambiar de pantalla

- **Registros, gráficas y Ajustes:**
  - lo que había se funde con lo nuevo en 200 ms, sin deslizamientos;
  - el título de la cabecera cambia a la vez;
  - se usa la misma técnica que el cambio de tema (View Transitions);
  - si el navegador no la tiene, cambia al instante, como ahora.
- **Pestañas de Ajustes y tabla / tarjetas:** el contenido nuevo entra con un fundido corto.
- **Cambiar de perfil:**
  - la pantalla se sigue montando de nuevo, a propósito para no mezclar datos, pero entra con un fundido en vez de parpadear;
  - la hoja de perfiles se cierra mientras llegan los datos, sin añadir espera.
- **«Atrás»:** hace el mismo fundido.

**Dónde.**
- Una función compartida `lib/view-transition.ts` (`withViewTransition`), que también usará el punto 7.
- `Dashboard.tsx`, `SettingsScreen.tsx` y `HistoryBody.tsx`.

## 6. Listas: lo nuevo y lo que se va

- **Registro nuevo:**
  - al guardarlo, su fila o tarjeta aparece resaltada con el color de acción suave, que se apaga en un segundo y medio;
  - el contador de la cabecera da un pequeño pulso.
- **Registro borrado:** al confirmar, su fila o tarjeta se funde antes de quitarla. Si el borrado falla, no se mueve nada.
- **«Mostrar más»:** los registros que se añaden entran con un fundido.
- **Perfiles y dispositivos con huella** (Ajustes): crear o quitar uno usa la misma animación.

- **Ventanas de editar, borrar y ver nota:** se abren con animación, pero al cerrarlas desaparecen de golpe, porque se quitan de la pantalla en el acto. Deben esperar a que termine la salida.

**Dónde.** `HistoryTableView.tsx`, `HistoryGridView.tsx`, `table/*Row.tsx`, `Dashboard.tsx`, `FamilySettings.tsx` y `PasskeySettings.tsx`. Las animaciones van en `globals.css` (`@keyframes`).

## 7. Apariencia

- **Color, tono y fondo:** se funden igual que el tema, con `withViewTransition`. Ahora cambian de golpe.

**Dónde.** `theme-provider.tsx`.

## 8. Estados y avisos

- **Guardar:**
  - al guardar bien, el icono del botón pasa a ✓ durante un segundo, además del aviso;
  - así se ve sin mirar la esquina de la pantalla.
- **Bloqueo:**
  - al desbloquear, la pantalla se funde en 200 ms en vez de desaparecer;
  - debajo ya está la app, así que se ve aparecer.
- **Contraseña incorrecta** en el login y en el modal de contraseña: la caja tiembla un momento (300 ms), como en el móvil. Ver decisión 3.
- **Pantalla de inicio:** ya se funde al pasar a la app; no se cambia.

**Dónde.** `SaveButton.tsx`, `AppLock.tsx`, `login/page.tsx`, y `PasskeySettings.tsx`.

## 9. Lo que no se hace

- **Animar las líneas de las gráficas:** se quitó por rendimiento en el móvil (MEJORAS-9).
- **Una librería de animación** (`motion` o similar): añadiría unos 30-40 KB y todo lo de arriba se puede hacer con CSS, `tailwindcss-animate` y View Transitions.
- **Números que suben contando, parallax o deslizamientos entre pantallas:** llaman la atención y no aportan en una app de salud.

## 10. Documentación

- `ANIMACIONES.md`, nuevo y para consultar como `MODALES.md`. Recoge las tres duraciones, qué se anima y qué no, el movimiento reducido y qué componentes usar (`Collapse`, `Segmented`, `withViewTransition`).

## Tests

**Unitarios**
- `Collapse` cerrado lleva `inert` y oculta el contenido a los lectores de pantalla.
- `Segmented` marca la opción elegida con `aria-pressed` y coloca el indicador en ella.
- `withViewTransition` aplica el cambio directamente si el navegador no lo admite o hay movimiento reducido.

**e2e** (con movimiento reducido)
- Siguen pasando los actuales.
- Plegar «Nuevo registro» deja los campos fuera de alcance; desplegarlo los devuelve sin perder lo escrito.
- Un registro nuevo sale marcado como recién añadido.

**A mano**
- En el móvil: fluidez y que nada se entrecorte, con el modo de movimiento reducido encendido y apagado.

---

## Decisiones

1. **Selectores con indicador:** → **Elegida la A.**
   - **A (recomendada):** un componente común `Segmented` que sustituye a los cuatro que hay. Más trabajo ahora, pero todos se comportan igual.
   - B: añadir el indicador a cada uno por separado, sin unificarlos.
2. **Cambio de pantalla:** → **Elegida la A.**
   - **A (recomendada):** fundido de lo viejo a lo nuevo con View Transitions, como el tema.
   - B: solo un fundido de entrada de lo nuevo, con CSS. Más simple, pero sin cruce.
3. **Contraseña incorrecta:** → **Elegida la A.**
   - **A (recomendada):** la caja tiembla un momento, además del mensaje.
   - B: solo el mensaje, como ahora.
4. **Hoja de perfiles:** → **Elegida la A.**
   - **A (recomendada):** se queda como está.
   - B: que se pueda cerrar arrastrándola hacia abajo. Necesita una librería de gestos (`vaul`).

## Fases

1. ✅ **La base:** duraciones, movimiento reducido, Playwright y respuesta al tocar (puntos 1 y 2).
2. ✅ **Desplegar y plegar:** `Collapse`, «Nuevo registro» y filtros (punto 3).
3. ✅ **Selectores con indicador** (punto 4).
4. ✅ **Cambiar de pantalla, de perfil y la apariencia** (puntos 5 y 7).
5. ✅ **Listas, estados y avisos** (puntos 6 y 8).
6. ✅ **Tests y `ANIMACIONES.md`** (punto 10).
