# Mejoras — decimocuarta revisión: la pantalla en la dirección

Objetivo: pulir las direcciones por pantalla (`?seccion=`) que se añadieron al cerrar MEJORAS-13 (commit `e68c89f`). Hoy funcionan recargar, los enlaces directos y «atrás». Esta revisión cubre los casos que se quedaron fuera: sin conexión, el historial del navegador, las pestañas de Ajustes y el móvil.

Va **antes que MEJORAS-11** (la base en casa): son cambios solo de la web, sin migración.

---

## 1. Sin conexión, recargar en una gráfica no abre la app

**Problema.** El service worker (`public/sw.js`) guarda cada página por su dirección exacta, con los parámetros incluidos. Al cambiar de pantalla, la dirección cambia con `history.pushState` y no se pide nada al servidor, así que `/es?perfil=…&seccion=pulso` nunca llega a guardarse. Sin conexión:
- Recargar en una gráfica o en Ajustes muestra el error del navegador en lugar de la app.
- Pasa lo mismo al abrir la PWA si se cerró estando en una gráfica.

Antes de `?seccion=` no pasaba, porque la dirección era siempre `/es?perfil=…`, que sí queda guardada. **Es una regresión** y va primero.

**Propuesta.**
- En `networkFirst`, si no hay copia de la dirección exacta, buscar la misma dirección sin `seccion` ni `ajustes`. `perfil` se mantiene: cada perfil se guarda por separado y nunca se enseña uno con otro elegido.
- Al ser la misma página, la app abre en la pantalla de la dirección (la lee del cliente) con los datos guardados.
- Subir la versión de la caché no hace falta: solo cambia cómo se busca.

**Tests.** Unitario de la función que quita los parámetros de pantalla (sacada de `sw.js` a un módulo que se pueda probar). e2e sin conexión (`context.setOffline(true)`): recargar en `?seccion=pulso` muestra la gráfica.

## 2. Entradas repetidas en el historial

**Problema.**
- Pulsar la pantalla en la que ya se está (por ejemplo, «Pulso» estando en Pulso) añade otra entrada igual. «Atrás» parece no hacer nada y hay que pulsarlo dos veces.
- Pulsar «Ajustes» estando en Ajustes vuelve a la pantalla anterior, pero **añadiendo** una entrada nueva. Después, «atrás» lleva otra vez a Ajustes, al revés de lo que se espera.

**Propuesta.**
- Si la pantalla pedida es la abierta, no se hace nada.
- Cerrar Ajustes con su botón: si la entrada anterior del historial es la pantalla de antes, `history.back()`. Si se llegó a Ajustes por un enlace directo, se sustituye la entrada (`replaceState`). Para distinguirlo, cada entrada que crea la app lleva una marca en `history.state`.

**Tests.** e2e: Pulso, Pulso otra vez y «atrás» vuelve a Registros. Registros, Ajustes, Ajustes otra vez y «atrás» sale de la app (no vuelve a Ajustes).

## 3. La pestaña de Ajustes también en la dirección

**Problema.**
- Recargar en Ajustes → Perfiles vuelve a la primera pestaña (Umbrales). Lo mismo con un enlace.
- Hay dos parámetros que hacen casi lo mismo: `?seccion=ajustes` (pantalla) y `?ajustes=account` (pestaña, solo para volver de Cambiar contraseña, y se borra al llegar). El segundo usa valores en inglés (`account`, `family`) y el primero en español (`pulso`, `peso`).

**Propuesta.**
- Una sola forma: `?seccion=ajustes&pestana=cuenta`, con valores en español (`umbrales`, `notificaciones`, `perfiles`, `apariencia`, `cuenta`).
- Cambiar de pestaña **sustituye** la entrada (`replaceState`), no añade otra: «atrás» sale de Ajustes, no recorre las pestañas.
- Una pestaña que la cuenta no tiene (módulo desactivado o lector en Umbrales) abre la primera que sí tiene, como ya pasa con las gráficas.
- `?ajustes=…` se sigue aceptando un tiempo, por los enlaces guardados, y se convierte al formato nuevo.
- La correspondencia pestaña ↔ valor va en `lib/section.ts`, junto a la de las pantallas.

**Tests.** Unitario de la correspondencia y de la pestaña no disponible. e2e: Ajustes → Perfiles, recargar, sigue en Perfiles. El e2e de Cambiar contraseña → Volver pasa a usar la dirección nueva.

## 4. «Atrás» en el móvil cierra primero lo que está abierto

**Problema.** En el móvil, «atrás» (el botón o el gesto del sistema) es lo primero que se prueba para cerrar algo. Hoy, con el menú lateral o una ventana abierta (nuevo registro, informe, confirmaciones), «atrás» cambia de pantalla por debajo y deja la ventana abierta encima.

**Propuesta.**
- Al abrir el menú lateral o una ventana a pantalla completa en el móvil, se añade una entrada al historial. «Atrás» la quita y cierra lo abierto, sin cambiar de pantalla.
- Cerrar con la X o tocando fuera quita esa entrada (`history.back()`), para que no se acumulen.
- Un único gancho (`useCloseOnBack(open, onClose)`) que usan el menú (`Sidebar`) y las ventanas grandes (`HealthDataForm`, `ReportDialog`). Las confirmaciones pequeñas no lo necesitan.

**Tests.** e2e con el tamaño del móvil: abrir el menú y «atrás» lo cierra y sigue en la misma pantalla. Abrir el nuevo registro y «atrás» lo cierra.

## 5. Umbrales sin guardar al salir con «atrás»

**Problema.** Salir de Ajustes con los botones de la app pide confirmación si hay umbrales sin guardar. Con «atrás» del navegador no se pregunta y los cambios se pierden sin aviso.

**Propuesta.**
- Si al pulsar «atrás» se sale de Ajustes con cambios sin guardar, se vuelve a poner la entrada de Ajustes y se pregunta. Si se confirma, se sale.
- La pregunta pasa de `window.confirm` a la ventana de confirmación de la app (`ConfirmDialog`), igual que las de Cuentas. De paso, también las otras dos que quedan con `window.confirm`: dejar un perfil (`FamilySettings`) y quitar un acceso (`MembersDialog`).

**Tests.** e2e: cambiar un umbral, «atrás», sale la pregunta; «Cancelar» sigue en Ajustes con el cambio; «Salir» va a la pantalla anterior.

## 6. El título de la pestaña del navegador dice dónde se está

**Problema.** El título es siempre «Vital.ai». En el historial del navegador, en los marcadores y en la lista de pestañas, todas las pantallas se ven iguales.

**Propuesta.** «Pulso · Vital.ai», «Ajustes · Vital.ai». Con varios perfiles se añade el nombre: «Pulso · Abuela · Vital.ai». Se usan los mismos textos que la cabecera (`getPageTitle`) y cambian con el idioma.

**Tests.** e2e: al abrir Pulso, el título es «Pulso · Vital.ai».

## 7. Cambiar de perfil mantiene la pantalla

**Problema.** El selector de perfil siempre abre Registros del otro perfil, aunque se estuviera mirando una gráfica. Para comparar el peso de dos personas hay que volver a buscar la gráfica cada vez.

**Propuesta.** El selector mantiene `?seccion=` (y la pestaña de Ajustes). Si el otro perfil no lleva esa medida, ya se abre Registros: lo decide `parseSection`, que ya comprueba las medidas y los módulos.

**Tests.** e2e: en Peso, cambiar de perfil, sigue en Peso; con un perfil sin peso, abre Registros.

## 8. Accesos directos a la app (opcional)

**Problema.** Ahora que cada pantalla tiene su dirección, se puede ir directo a ella, pero solo pegando el enlace.

**Propuesta.**
- `shortcuts` en el manifiesto de la PWA: al mantener pulsado el icono, «Nuevo registro» y «Gráficas».
- `?nuevo=1` abre el formulario de nuevo registro (solo si la cuenta puede editar el perfil). Lo usarían el acceso directo y el recordatorio: al tocar «Recordatorio · Abuela», se abre ya el formulario de ese perfil.
- Como el 3, el parámetro se quita al abrir el formulario, para que recargar no lo vuelva a abrir.

**Tests.** Unitario del manifiesto. e2e: `?nuevo=1` abre el formulario; un lector no lo ve.

---

## Decisiones

Elegidas el 12/12/2026: la opción A en las dos.

1. **Idioma de los valores de la dirección.**
   - **A (recomendada):** siempre en español (`?seccion=pulso`), también en catalán. Un enlace sirve en los dos idiomas y cambiar de idioma no cambia la dirección.
   - B: cada idioma con los suyos (`?seccio=pols` en catalán). Más natural, pero hay que traducir los enlaces al cambiar de idioma y aceptar los dos.
2. **Accesos directos (punto 8).**
   - **A (recomendada):** hacerlos ahora, con «Nuevo registro» y «Gráficas».
   - B: dejarlos para más adelante.

## Fases

Ordenadas para que la regresión vaya primero. Ninguna necesita migración ni toca la API.

1. ✅ **Sin conexión, recargar en una gráfica** (punto 1).
2. ✅ **Historial sin entradas repetidas** (punto 2).
3. ✅ **Pestaña de Ajustes en la dirección** (punto 3).
4. ✅ **«Atrás» en el móvil y umbrales sin guardar** (puntos 4 y 5), con `ConfirmDialog` en lugar de `window.confirm`.
5. ✅ **Título de la pestaña y perfil con la misma pantalla** (puntos 6 y 7).
6. ✅ **Accesos directos** (punto 8), según la decisión 2.
