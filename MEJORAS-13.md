# Mejoras — decimotercera revisión: pulir los perfiles compartidos

Objetivo: cerrar los huecos que dejó MEJORAS-12 ahora que una misma cuenta puede llevar varios perfiles y un perfil puede estar compartido entre varias cuentas.

Salen de la revisión final de MEJORAS-12 (sección 9 de ese documento). Va **antes que MEJORAS-11** (la base en casa): el punto 5 (quién apuntó cada registro) prepara el terreno para distinguir las mediciones que lleguen de una base.

---

## 1. Las notificaciones dicen de qué perfil son

**Problema.** Con varios perfiles, una notificación no dice de quién es:
- La alerta tiene el título «Alerta · Vital.ai» y los valores («Tensión 160/95»), pero no el nombre de la persona.
- El recordatorio tampoco lleva el nombre.
- Al tocar cualquiera de las dos se abre `/es`, es decir, el **último perfil usado** en ese dispositivo, que puede no ser el de la alerta.
- Todos los recordatorios usan la misma etiqueta (`reminder`). En el móvil, el recordatorio de un perfil **sustituye** al de otro y se pierde.

**Propuesta.**
- Título con el nombre del perfil: «Alerta · Abuela», «Recordatorio · Abuela». Solo para las cuentas con acceso a más de un perfil; con uno solo se queda como ahora («Alerta · Vital.ai»), porque suele llamarse «Principal» (ver la decisión 1).
- Al tocarla se abre ese perfil: `url: /es?perfil=<id>`. El service worker ya navega a la `url` que llega, así que no hay que tocarlo.
- Etiqueta del recordatorio por perfil: `reminder-<profileId>`. La de las alertas ya es única (`metric-<id>`).

**Dónde.**
- API: `notification-message.ts` (`buildAlertMessage` y `buildReminderMessage` reciben el perfil), `notifications.service.ts` y `reminders.service.ts` (pasan el perfil y saben cuántos perfiles tiene cada cuenta destinataria).
- `findForProfile` devuelve, con cada suscripción, cuántos perfiles tiene esa cuenta, para decidir si el título lleva el nombre.

**Tests.** Mensajes con y sin nombre; la `url` lleva el perfil; dos recordatorios de perfiles distintos tienen etiquetas distintas.

## 2. El diálogo del informe solo ofrece las medidas del perfil

**Problema.** MEJORAS-12 dice que una medida desactivada desaparece «del diálogo del informe». Pero las casillas de gráficas (Tensión, Pulso, Oxígeno, CA125, Peso) siguen saliendo todas, aunque el informe luego las omita.

**Propuesta.**
- `ReportDialog` filtra las gráficas con `useMeasures()`.
- La correspondencia pestaña → medida (`bp` → `bloodPressure`…) hoy está repetida en `Sidebar`. Pasa a `lib/measures.ts` y la usan los dos.
- Si la dirección del informe pide una gráfica desactivada (un enlace antiguo), se ignora, como ya pasa con los datos.

**Tests.** Unitario del diálogo con una medida desactivada: su casilla no sale.

## 3. En el móvil se ve qué perfil está abierto

**Problema.** En el móvil, el selector de perfil está dentro del menú. Sin abrirlo no se sabe qué perfil está abierto, y es fácil **apuntar una medición en el perfil equivocado**.

**Propuesta.** Solo cuando la cuenta tiene más de un perfil:
- En la cabecera del móvil, el nombre del perfil debajo del título de la pantalla («Registros · Abuela»). Al tocarlo se abre el menú con el selector.
- En «Nuevo registro», el nombre del perfil al lado del título, en el móvil y en el escritorio: es el momento en el que más importa.

**Tests.** e2e con dos perfiles: el nombre sale en la cabecera del móvil y en el formulario; con uno solo no sale.

## 4. Correos de los miembros: solo para el propietario

**Problema.** En «Personas con acceso», cualquier miembro, también un lector, ve el correo de los demás. En una familia es razonable, pero un correo es un dato personal y un lector no lo necesita para nada.

**Propuesta.**
- La API devuelve el correo de los miembros **solo al propietario**, que lo necesita para gestionar el acceso.
- Editores y lectores ven el nombre de la cuenta. Si no tiene nombre, el correo enmascarado (`a•••@gmail.com`) (ver la decisión 2).
- Su propia fila siempre con su correo.
- Explicarlo en PRIVACIDAD.md.

**Tests.** HTTP: un lector recibe los miembros sin correos ajenos; el propietario, con correos.

## 5. Quién apuntó cada registro

**Problema.** En un perfil compartido no consta quién apuntó cada medición o evento. Si hay un valor raro, no se sabe a quién preguntar. Con MEJORAS-11 además habrá mediciones que no apunta nadie: las envía la base.

**Propuesta.**
- Columna `createdById` (opcional) en `health_metrics` y `health_events`, con clave foránea a `User` y `ON DELETE SET NULL`. La pone la API con la cuenta de la sesión, nunca la web.
- Los registros anteriores quedan sin autor (no se inventa).
- Los pendientes sin conexión ya se envían con la sesión de quien los hizo (MEJORAS-12, fase 4), así que el autor sale bien.
- En la web, en perfiles con más de un miembro: «Apuntado por Ana» en el detalle de la tarjeta y como texto al pasar por encima en la tabla. Con un solo miembro no se muestra (siempre sería él).
- Editar un registro no cambia su autor.
- En MEJORAS-11, las mediciones de una base llevarán su origen («Base de casa») en vez de una cuenta.

**Necesita una migración** (la aplica el usuario, después de una copia de seguridad). Hay que añadir las columnas a `backup.ts` y `restore.ts`.

**Tests.** HTTP: el autor es la cuenta de la sesión aunque la petición diga otra; al borrar la cuenta, los registros quedan sin autor.

## 6. Cuenta desactivada que es la única propietaria de un perfil

**Problema.** Si el administrador desactiva una cuenta que es la **única propietaria** de un perfil, nadie puede dar ni quitar accesos a ese perfil, ni cambiarle el nombre o las medidas, hasta que se reactive. Hoy no se avisa.

**Propuesta.**
- Al pedir desactivar una cuenta, la confirmación dice: «Es la única propietaria de 2 perfiles. Mientras esté desactivada, nadie podrá gestionar quién tiene acceso a ellos».
- El administrador solo ve **el número**, nunca los nombres ni los datos de los perfiles: no debe saber qué perfiles hay.
- Se cuenta con los propietarios **activos**: si los demás propietarios también están desactivados, también cuenta.
- No se bloquea la desactivación: puede ser urgente (un móvil robado, por ejemplo).

**Dónde.** `GET /admin/users` añade `soleOwnerProfiles` (número) a cada cuenta, y `AdminAccounts` lo usa en el texto de confirmación.

**Tests.** HTTP: el número es correcto con un propietario, con dos y con el otro propietario desactivado; la respuesta no incluye ningún nombre de perfil.

## 7. Borrar un perfil desde la app

**Problema.** MEJORAS-12 dice que el propietario puede borrar el perfil, pero solo se puede con el script (`npm run profile -- delete`), que exige acceso a la base de datos. PRIVACIDAD.md también lo cita como pendiente para poder ejercer el derecho de supresión.

**Propuesta.**
- `DELETE /profiles/:id`, solo para el propietario (ver la decisión 3). Borra en cascada mediciones, eventos, ajustes, miembros y avisos.
- En Ajustes → Perfiles, un botón «Borrar perfil» (icono de papelera) en los perfiles de los que se es propietario.
- Confirmación fuerte:
  - Dice qué se borra: «Se borrarán 312 mediciones y 14 eventos. No se puede deshacer».
  - Si hay más miembros, los nombra: «Ana y Pedro perderán el acceso».
  - Ofrece descargar antes la copia en JSON del perfil.
  - Hay que escribir el nombre del perfil para confirmar.
- Después se abre otro perfil de la cuenta o, si no queda ninguno, la pantalla «Todavía no tienes ningún perfil».
- Los pendientes sin conexión de ese perfil, al enviarse, reciben 404 y quedan apartados como rechazados (ya funciona así).
- El script `npm run profile` se mantiene para el administrador técnico.

**Tests.** HTTP: un editor o un lector no pueden borrarlo; tras borrarlo, sus datos dan 404 a todos los miembros. e2e del flujo de confirmación.

## 8. Retoques pequeños

- **«Volver» en Cambiar contraseña** vuelve a Registros. Debería volver a Ajustes → Cuenta, que es desde donde se llega.
- **Al cerrar sesión, borrar la cookie del último perfil abierto** (`vitalai-profile`). Hoy no hace daño (si la cuenta siguiente no tiene acceso a ese perfil, se ignora), pero es más limpio no dejar rastro de la sesión anterior.

## Decisiones

Elegidas el 11/12/2026: la opción A en las decisiones 1, 2 y 3. La 4 sigue abierta: se decide al llegar a la fase 7.

1. **Nombre del perfil en las notificaciones.**
   - **A (recomendada):** solo si la cuenta destinataria tiene más de un perfil.
   - B: siempre, también con un solo perfil.
2. **Qué ven editores y lectores en «Personas con acceso».**
   - **A (recomendada):** el nombre; si la cuenta no tiene nombre, el correo enmascarado.
   - B: el correo completo, como ahora, y solo se explica en PRIVACIDAD.md.
3. **Quién puede borrar un perfil.**
   - **A (recomendada):** cualquier propietario, con la confirmación fuerte del punto 7.
   - B: solo si es el único miembro; si hay más, primero tiene que quitarlos.
4. **Quién apuntó cada registro (punto 5).** Hacerlo ahora o dejarlo para MEJORAS-11, que también necesita una migración y podría ir en la misma.

## Fases

Ordenadas para que lo que más se nota vaya primero y la única migración vaya al final.

1. ✅ **Notificaciones con el perfil** (punto 1). Solo API.
2. ✅ **Informe y perfil visible en el móvil** (puntos 2 y 3). Solo web.
3. ✅ **Retoques pequeños** (punto 8).
4. ✅ **Correos solo para el propietario** (punto 4) y PRIVACIDAD.md.
5. ✅ **Aviso al desactivar la única propietaria** (punto 6).
6. ✅ **Borrar un perfil desde la app** (punto 7) y PRIVACIDAD.md.
7. ✅ **Quién apuntó cada registro** (punto 5). Con migración; podría ir junto con la de MEJORAS-11.

Las fases 1–6 no necesitan migración.
