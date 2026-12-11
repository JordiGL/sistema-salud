# Mejoras — duodécima revisión: varias personas en la misma app

Objetivo: que varios familiares usen Vital.ai, cada uno con sus mediciones, eventos, umbrales y avisos, sin ver los datos de los demás salvo que se compartan.

Va **antes que MEJORAS-11** (la base en casa): las mediciones automáticas tendrán que saber de qué persona son.

---

## Punto de partida

Antes de MEJORAS-12 todo daba por hecho que había una sola persona:

| Qué | Antes | Problema con varias personas |
|---|---|---|
| Mediciones (`HealthMetric`) y eventos (`HealthEvent`) | Sin dueño. `GET /metrics` devuelve todas. | Cualquiera vería y podría editar lo de todos. |
| Umbrales y recordatorio (`Setting`, claves `thresholds` y `reminder`) | Uno para toda la app | Cada persona necesita sus límites (el peso, la tensión…) y su hora de recordatorio. |
| Suscripciones push (`PushSubscription`) | Sin dueño: a todos los móviles les llegan todas las alertas | Cada uno debe recibir solo las de las personas que sigue. |
| Usuarios (`User`) | Solo se crean con un script local | No se puede dar de alta a un familiar desde la web. |
| Cola sin conexión (móvil) | Los registros pendientes no dicen de quién son, y se conservan si la sesión caduca | Si después entra otra persona en ese móvil, se enviarían a **su** historial. |
| Copias de seguridad y restauración | Copian todas las tablas | Tienen que incluir las tablas nuevas. |

## 1. Cuentas y personas (decidido: modelo B)

**Modelo A: cada cuenta es una persona.**
- Cada familiar entra con su correo y solo ve lo suyo. Es lo más sencillo.
- Problema: tu abuela no tiene móvil ni correo. Para llevar sus datos necesitaría una cuenta propia cuya contraseña tendrías tú, y nadie más de la familia podría verlos.

**Modelo B: cuentas y perfiles (recomendado).**
- Una **cuenta** es quien entra (correo y contraseña).
- Un **perfil** es la persona de la que se guardan los datos.
- Cada cuenta tiene acceso a uno o varios perfiles. Por ejemplo:
  - Tú: tu perfil y el de tu abuela.
  - Tu madre: su perfil y el de tu abuela.
  - Tu abuela: no necesita cuenta, su perfil lo llevan otros.
- Encaja con MEJORAS-11: la base de casa envía al **perfil** de tu abuela, sin que ella tenga cuenta.

Permisos por perfil (por cada cuenta que tiene acceso):
- **Propietario**: lo ve y lo edita todo, comparte el perfil con otros, le cambia el nombre y elige sus medidas. Borrarlo, de momento, solo con el script (punto 6).
- **Editor**: añade, edita y borra mediciones y eventos, y cambia los umbrales y el recordatorio.
- **Lector**: solo ve, descarga y hace informes. Útil para alguien que solo quiere estar al tanto.

El resto del plan supone el modelo B.

## 2. Base de datos

Tablas nuevas:
- `Profile`: `id`, `name` («Abuela», «Jordi»), `createdAt`.
- `ProfileMember`: `profileId`, `userId`, `role` (`owner`, `editor` o `viewer`). Es única por pareja perfil-cuenta.

Cambios:
- `HealthMetric` y `HealthEvent`: `profileId` obligatorio, con índice `(profileId, createdAt)` y `(profileId, date)`.
- `Setting`: pasa a ser por perfil, con clave `(profileId, key)`. Los umbrales, el recordatorio y las **medidas del perfil** (punto 4) son de cada persona.
- `UserModule`: `userId`, `module`. Guarda los módulos **desactivados** de cada cuenta, así que una cuenta sin filas los tiene todos (punto 4).
- `PushSubscription`: `userId`. Las alertas llegan a los móviles de las cuentas que tienen acceso al perfil **y las han activado** (`ProfileAlert`, punto 5).
- `User`: `name` opcional, `isAdmin`, `disabledAt`, `lastLoginAt` y `mustChangePassword` (ver punto 4).

**Migración de los datos actuales**, en la misma migración:
1. Crear un perfil llamado «Principal» y hacerte propietario. Tu cuenta queda marcada como administradora.
2. Asignarle todas las mediciones, eventos, umbrales y el recordatorio actuales.
3. Asignar las suscripciones push existentes a tu cuenta.

Nada se pierde y, al entrar, se ve lo mismo que antes. Se aplicó en producción tras una copia de seguridad.

## 3. API

**Rutas por perfil**, para que el perfil vaya siempre explícito en la ruta:
- `/profiles/:profileId/metrics`, `/profiles/:profileId/metrics/events`, `/profiles/:profileId/settings/thresholds`…
- `GET /profiles`: los perfiles a los que tiene acceso la cuenta, con el permiso de cada uno y los avisos que la cuenta tiene activados.

**Un guard de acceso a perfil** en todas esas rutas:
- Comprueba que la cuenta tiene acceso a ese perfil y con qué permiso. Si no, responde **404** (y no 403), para no revelar que el perfil existe.
- Un lector solo puede usar `GET`, salvo lo que es suyo: dejar el perfil, elegir sus avisos y probar el recordatorio (`@ViewerCanWrite`).

**Cada consulta filtra por `profileId`**, también al editar o borrar por `id`. Si no, la cuenta A podría borrar un registro de B adivinando su identificador. Hay que tener cuidado con:
- **Evitar duplicados con `clientId`**: si llega un `clientId` que ya existe **en otro perfil**, no se devuelve ese registro (sería ver datos ajenos). Se rechaza.
- **Alertas y estados**: se calculan con el historial **de ese perfil**. La regla del peso, por ejemplo, no debe mezclar personas.

**Tests de aislamiento**, uno por ruta: la cuenta A no puede leer, editar, borrar ni duplicar nada del perfil de B.

## 4. Administrador, cuentas y acceso a perfiles

Hay dos niveles separados:
- **Gestión de cuentas**: quién puede entrar en la app. Lo lleva el **administrador**.
- **Acceso a cada perfil**: quién ve y edita los datos de una persona. Lo lleva el **propietario** de ese perfil.

No hay registro abierto: es una app de datos de salud, y nadie debería poder crearse una cuenta solo.

### Administrador

- Una cuenta con `isAdmin`: la tuya, marcada en la migración. Puede haber más de una, pero siempre al menos una.
- **Ajustes → Cuenta → Cuentas** (solo administradores):
  - **Crear cuenta**: correo, nombre y una **contraseña temporal** que se muestra una sola vez para dársela al familiar. Al entrar por primera vez, se le obliga a cambiarla.
  - **Restablecer la contraseña** de cualquier cuenta: genera otra temporal. Sustituye al «He olvidado mi contraseña» mientras no haya envío de correos.
  - **Desactivar o reactivar** una cuenta. Al desactivarla se cierran sus sesiones (con `sessionVersion`) y deja de poder entrar. Sus perfiles y datos no se borran.
  - **Lista de cuentas**: correo, nombre, último acceso y si está activa.
  - Dar o quitar el permiso de administrador. Nadie puede quitarse el permiso ni desactivarse a sí mismo, así que siempre queda al menos uno.
- **El administrador no ve los datos de salud de los demás.** Ser administrador da poder sobre las cuentas, no sobre los historiales:
  - Solo ve los perfiles a los que tiene acceso como cualquier otra cuenta, porque se los han compartido o porque los ha creado él.
  - La lista de cuentas no muestra perfiles, mediciones ni eventos de nadie.
  - Tampoco puede darse acceso a sí mismo a un perfil ajeno: eso solo lo hace el propietario del perfil.
  - La API lo garantiza: el guard de perfil (punto 3) no tiene ninguna excepción para administradores, y hay un test que lo comprueba.
  - Esto vale para la web y la API. Quien tenga acceso a la base de datos o a las copias de seguridad (hoy, tú) técnicamente puede verlo todo; se explica en PRIVACIDAD.md.

### Acceso a perfiles

- **Ajustes → Perfiles** (cualquier cuenta; en el plan se llamaba «Familia»):
  - **Crear perfil** (p. ej. «Abuela»). Quien lo crea es su propietario.
  - Para los perfiles de los que eres propietario: **dar acceso** a una cuenta que ya existe (por su correo), con un permiso; cambiar el permiso; quitar el acceso.
  - **Dejar un perfil** compartido contigo.
  - Un perfil siempre tiene al menos un propietario. Si el único propietario se va, antes tiene que pasar la propiedad a otro.
- Si el correo no tiene cuenta, se indica que hay que pedirle una al administrador. Los propietarios no crean cuentas.

### Contraseñas

- **Cambiar la contraseña** desde Ajustes → Cuenta, para todas las cuentas, en su propia página. Cierra las sesiones de los demás dispositivos.
- Sin envío de correos por ahora. Las invitaciones por email y el «He olvidado mi contraseña» se dejan para más adelante, porque necesitan un servicio de correo.

### Módulos por cuenta

El administrador puede activar o desactivar partes de la app para cada cuenta. **Una cuenta nueva empieza con todos activados.**

| Módulo | Qué incluye | Qué se bloquea en la API |
|---|---|---|
| `alerts`: Alertas y recordatorios | Notificaciones push, recordatorio diario, Ajustes → Notificaciones | Suscribirse, cambiar el recordatorio y probar avisos. A esa cuenta no se le envía nada. |
| `exports`: Descargas | Botones CSV, XML y JSON | Nada: los archivos se generan en el navegador con los datos que ya se ven |
| `report`: Informe para el médico | Botón «Informe» y la página del informe | La página `/informe` redirige a la principal |
| `thresholds`: Umbrales | Cambiar los límites de aviso y alerta (la pestaña Umbrales) | `PUT /profiles/:id/settings/thresholds`. Leerlos no: los estados de la tabla y las gráficas dependen de ellos |
| `charts`: Gráficas | Las pestañas Tensión, Pulso… con sus gráficas | Nada: solo se ocultan (los datos son los mismos del historial) |
| `devices`: Base en casa | Dar de alta y gestionar bases (MEJORAS-11, aún sin hacer) | Las rutas de bases, cuando existan |

- **Ajustes → Cuenta → Cuentas**: el botón «Módulos» de cada cuenta abre una ventana con un interruptor por módulo.
- **El administrador siempre tiene todos.** Sus propios módulos no se pueden desactivar.
- Un guard (`ModuleGuard`) en las rutas de cada módulo comprueba en la base de datos que el módulo está activo para esa cuenta. Si no, responde **403**. La web oculta los botones y pantallas de los módulos desactivados.
- **Se combinan con los permisos de perfil**: para hacer algo hacen falta las dos cosas. Para descargar el CSV del perfil de la abuela necesitas acceso a ese perfil **y** el módulo de descargas.
- **Límite de descargas e informe**: quien puede *ver* los datos siempre puede copiarlos a mano o hacer capturas. Desactivar estos módulos simplifica la app y evita descargas por error, pero no es una medida de seguridad. Para que alguien no tenga los datos, no se le da acceso al perfil.
- Los módulos desactivados no borran nada: al reactivarlos, todo sigue igual. Al desactivar `alerts` se borran las suscripciones push de esa cuenta, para que no le llegue nada.

### Medidas por perfil

Cada perfil elige **qué medidas lleva**: tensión, pulso, oxígeno, CA125 y peso. Por ejemplo, el CA125 para el perfil de la abuela y no para el tuyo.

- Lo cambia el **propietario** del perfil en Ajustes → Perfiles → el perfil → «Medidas» (icono de regla). Se guarda en `Setting` con la clave `measures`.
- **Por defecto, todas activadas.** El perfil actual, tras la migración, también las tiene todas.
- Una medida desactivada **desaparece de todo ese perfil**:
  - Del formulario de nuevo registro y de edición.
  - De las pestañas del menú (no sale la gráfica de CA125).
  - De las columnas de la tabla, las tarjetas y los filtros.
  - De los umbrales y los avisos: no se avisa de una medida que no se lleva.
  - Del diálogo y del contenido del informe.
- **No se borra nada**: si había mediciones de esa medida, se conservan y vuelven a verse al reactivarla.
- **La API** rechaza valores nuevos de una medida desactivada (400, con un mensaje claro), también los que lleguen de una base de MEJORAS-11. Así no se guardan datos que nadie va a ver.
- Al menos una medida tiene que quedar activa.

## 5. Web

- **Selector de perfil** arriba en la barra lateral (en el móvil, dentro del menú), solo si la cuenta tiene más de uno. Muestra el nombre del perfil activo («Abuela ▾»). Al cambiar, se recarga con los datos de ese perfil.
- **El perfil va en la dirección** (`/es?perfil=…`), y se recuerda el último usado. Así la caché sin conexión del móvil guarda cada perfil por separado y nunca enseña los datos de uno con otro seleccionado.
- **Permisos en pantalla**: un lector no ve los botones de añadir, editar ni borrar, ni el formulario de umbrales.
- **Cola sin conexión**: cada registro pendiente guarda su `profileId` y la cuenta que lo hizo.
  - Solo se envía con la sesión de esa misma cuenta.
  - Si entra otra cuenta en el móvil, esos pendientes no se envían ni se le muestran.
- **Informe**: el nombre del perfil va en la cabecera («Informe de salud · Abuela») cuando la cuenta tiene más de un perfil. Con uno solo se omite, porque suele ser el nombre genérico «Principal».
- **Avisos**: en Ajustes → Notificaciones, cada cuenta elige de qué perfiles recibir alertas y recordatorios.
  - Nueva tabla `ProfileAlert`: `userId`, `profileId`, `alerts` (sí/no) y `reminders` (sí/no).
  - **Desactivadas por defecto**: al recibir acceso a un perfil, no llega ningún aviso hasta que esa cuenta las active. Así, compartir un perfil no llena de notificaciones el móvil de nadie.
  - En la migración, tu cuenta queda con las alertas y el recordatorio **activados** para tu perfil, para que sigas recibiendo lo mismo que ahora.
  - Las alertas solo se envían a los móviles de las cuentas que las tienen activadas para ese perfil, que siguen teniendo acceso a él y que tienen el módulo `alerts`.
- **Módulos y medidas**: `GET /me` devuelve los módulos activos de la cuenta, y `GET /profiles/:id/settings/measures` las medidas del perfil. La web solo pinta lo que corresponde, sin parpadeos (lo carga el servidor antes de pintar).

## 6. Seguridad y privacidad

- Cerrar sesión borra la caché del dispositivo. Al llegar al login (con conexión) se borran también las páginas guardadas. Los registros pendientes de otra cuenta **no se borran**, para no perder datos sin enviar, pero no se muestran ni se envían hasta que esa cuenta vuelva (ver la fase 10).
- El límite de intentos de inicio de sesión sigue por IP, y se añade otro por correo.
- Las rutas de administración (`/admin/users…`) tienen su propio guard, que comprueba `isAdmin` en la base de datos en cada petición, no solo en el token. Así, quitar el permiso surte efecto al momento.
- Una cuenta desactivada no puede iniciar sesión ni renovar el token.
- Las contraseñas temporales caducan a los 7 días si no se usan.
- Hay que actualizar PRIVACIDAD.md: quién puede ver los datos de cada perfil, qué puede y qué no puede hacer el administrador, y cómo se quita el acceso.
- En copias de seguridad y restauración van las tablas nuevas. Se mantiene la opción de restaurar todo, y se añade la de **exportar o borrar un perfil** concreto, por si un familiar deja de usar la app. La exportación de un perfil es para guardarla o entregársela a esa persona: `npm run restore` no la restaura (restaura copias completas).

## 7. Fases

Estado a 11/12/2026: **todas las fases en producción** (fases 1–4 en `7e86346`, 5–10 en `9afdb0e`).

1. ✅ **Base de datos y migración**: perfiles, miembros, `profileId` en todo y datos actuales asignados a tu perfil. Las tablas nuevas, en la copia de seguridad.
2. ✅ **API**: rutas por perfil, guard de acceso, filtro en todas las consultas y tests de aislamiento.
3. ✅ **Web con un solo perfil**: usar las rutas nuevas sin que cambie nada visible. Es un buen punto para subir a producción y comprobar que todo sigue igual.
4. ✅ **Cola sin conexión** por cuenta y perfil.
5. ✅ **Administrador**: Ajustes → Cuentas, contraseñas temporales, desactivar cuentas y cambio de contraseña.
6. ✅ **Módulos por cuenta**: tabla, guard en la API, interruptores en Ajustes → Cuentas y ocultar en la web.
7. ✅ **Ajustes → Perfiles**: crear perfiles, compartirlos y elegir sus medidas.
8. ✅ **Medidas por perfil** en toda la web (formularios, menú, tabla, gráficas, umbrales, avisos, informe) y en la API.
9. ✅ **Selector de perfil**, permisos en pantalla, informe con nombre y avisos por perfil.
   - Con varios perfiles, la dirección lleva siempre `?perfil=…`; se recuerda el último abierto en el dispositivo (cookie con solo el id).
   - Un lector no ve el formulario de nuevo registro, editar ni borrar, la pestaña Umbrales ni la configuración del recordatorio.
   - Avisos de cada perfil en Ajustes → Notificaciones (los perfiles nuevos, desactivados).
10. ✅ **PRIVACIDAD.md** y revisión final de seguridad.
   - Explicar quién ve cada perfil, qué hace y qué no el administrador, cómo se quita un acceso y el límite técnico (base de datos y copias).
   - Límite de intentos de inicio de sesión también por correo (5 por minuto; se guarda su hash).
   - Exportar o borrar un perfil concreto: `npm run profile -- list | export <id> | delete <id> --yes`.
   - Al entrar con otra cuenta: las páginas guardadas ya se borraban en el login; los pendientes de la otra cuenta no se borran (se perderían sus datos), pero no se muestran ni se envían hasta que vuelva.

## 8. Decisiones

- **Modelo B**: cuentas y perfiles.
- **Tres permisos por perfil**: propietario, editor y lector.
- **Alertas de un perfil compartido: cada cuenta las activa** si las quiere (punto 5).
- Hay un **administrador** que gestiona las cuentas y **no ve los datos de salud** de los demás salvo que se los compartan.
- **Alta de cuentas con contraseña temporal** que da el administrador, sin correos por ahora.
- **Módulos por cuenta** (alertas, descargas, informe, umbrales, gráficas, base en casa), que activa o desactiva el administrador. Las cuentas nuevas empiezan con **todos activados**.
- **Medidas por perfil**, que elige el propietario. Por defecto, todas.
- **Selector de perfil en la barra lateral**, con el perfil en la dirección y el último recordado en el dispositivo.
- **Los pendientes sin conexión de otra cuenta no se borran** al entrar con otra: se ocultan y esperan a que vuelva.

## 9. Mejoras detectadas en la revisión final

Los huecos que salieron en la revisión final (notificaciones sin el nombre del perfil, el diálogo del informe, el perfil abierto en el móvil, los correos de los miembros, quién apuntó cada registro, la única propietaria desactivada y borrar un perfil desde la app) están en **MEJORAS-13**.
