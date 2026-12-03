# Mejoras — sexta revisión

Revisión del código de la web y de la API, de la configuración (CI, workflows, Vercel) y de las dependencias. MEJORAS-5 está completa. Esta vez sin capturas: la revisión visual se hizo en la quinta.

Dependencias: `npm audit` limpio en las dos y nada urgente por actualizar (Next 16.5 llegará con Dependabot; TypeScript 7, ESLint 10 y Prisma 8 siguen esperando).

---

## 1. Funcionamiento

### 1.1 Los recordatorios casi nunca se lanzan ✅
El workflow *Recordatorios* está programado cada 5 minutos, pero GitHub solo lo ha ejecutado **3 veces en 3 días** (2/12 a las 15:00, 3/12 a las 17:30… hora de Madrid), en lugar de unas 860. GitHub no garantiza los workflows programados: con carga los retrasa o se los salta, y con intervalos tan cortos se salta casi todos. En la práctica, el recordatorio llega cuando GitHub decide lanzar el workflow, horas después de la hora elegida, o ese día no llega.

Opciones:
- **A. Supabase `pg_cron` + `pg_net`** (recomendada): la propia base de datos llama a la API cada 5 minutos. Es gratis en el plan actual, está en la misma región (Frankfurt) y no depende de nadie más. La clave `CRON_SECRET` se guarda en el Vault de Supabase (no en el repositorio, que es público). La migración la aplicas tú, como las demás.
- **B. Un servicio externo de cron** (p. ej. cron-job.org): fiable y sin tocar la base de datos, pero hay que darle a un tercero la dirección de la API y `CRON_SECRET`. Esa clave solo permite lanzar el recordatorio, no ver datos.
- **C. Vercel Cron**: en el plan gratuito solo una vez al día y con una hora de margen; se perdería la elección de hora y minuto.

Con A o B se puede quitar el workflow de GitHub.

**Hecho** (activado y comprobado: la API responde 200): opción A con `api-app/scripts/reminders-cron.sql`, que se ejecuta a mano en el SQL Editor (no es una migración: depende de dos secretos del Vault y solo vale en Supabase). Quitado el workflow de GitHub. Pasos en el README.

---

## 2. Seguridad

### 2.1 El intermediario deja leer el token desde JavaScript ✅
El token de la sesión está en una cookie `httpOnly` precisamente para que un script de la página no pueda leerlo. Pero `/api/backend/*` reenvía cualquier ruta de la API, también `auth/refresh`: un `fetch('/api/backend/auth/refresh', { method: 'POST' })` desde la propia web devuelve un token nuevo y válido en el cuerpo de la respuesta. Hoy no hay ninguna vía conocida para meter un script ajeno en la página, pero si la hubiera, podría llevarse una sesión de un día.

Por la misma vía, `/api/backend/auth/login` se salta el límite de intentos de la web (5 por minuto e IP) y queda solo el de la API.

Arreglo: que el intermediario rechace las rutas `auth/*` (login, renovación y cierre ya tienen sus propias rutas en `/api/auth/*`). Unas pocas líneas y un test.

**Hecho:** el intermediario solo reenvía `metrics`, `settings` y `notifications` (lista exacta, porque la API no distingue mayúsculas) y rechaza los segmentos `.` y `..`; el resto da 404.

### 2.2 El login tarda distinto si el correo no existe ✅
Con un correo que no existe, la API responde al momento; con el correo correcto y una contraseña mala, tarda lo que tarda bcrypt en comprobarla. Midiendo el tiempo de respuesta se puede saber si un correo es el de la cuenta. Con un solo usuario importa poco, pero se arregla comparando también contra un hash ficticio cuando el usuario no existe.

**Hecho:** sin usuario también se compara la contraseña, contra un hash ficticio del mismo coste.

---

## 3. Datos

### 3.1 Al editar se puede dejar un registro vacío ✅
Al crear, la API exige al menos una medición; al editar (`PATCH`), no: se pueden poner a `null` todos los valores y queda un registro sin datos. La web ya lo impide en el formulario, así que solo pasa llamando a la API a mano. Arreglo: comprobar el registro resultante al editar.

**Hecho:** si al editar se borran valores, la API comprueba que quede al menos una medición (400 si no).

### 3.2 Registros sin conexión duplicados ✅
Si un registro guardado sin conexión se envía, la API lo guarda pero la respuesta no llega (la red se corta justo entonces), el registro se queda en la cola y se vuelve a enviar: queda duplicado. Es raro, pero en el móvil con poca cobertura puede pasar. Arreglo: un identificador por registro, generado en el dispositivo, que la API use para no guardar dos veces el mismo registro (hace falta una migración). Prioridad baja.

**Hecho:** la web genera un identificador por registro y evento (`clientId`), el mismo en el primer envío y en los reintentos; la API lo usa como `id` y, si ya existe, devuelve el guardado sin duplicar ni volver a avisar. No ha hecho falta migración.

### 3.3 La tabla de intentos de login no se vacía del todo ✅
Cada intento borra los antiguos **de la misma IP**; los de otras IPs se quedan para siempre. Crece muy despacio (una fila por intento), pero no tiene sentido guardarlos. Arreglo: borrar todos los de hace más de un minuto, sea cual sea la IP.

**Hecho:** cada intento borra todos los de hace más de un minuto.

---

## 4. Limpieza ✅

- `web-app/public`: `file.svg`, `globe.svg`, `next.svg`, `vercel.svg` y `window.svg` son de la plantilla de Next y no se usan.
- `api-app`: las dependencias de desarrollo `ts-loader`, `ts-node`, `tsconfig-paths`, `source-map-support` y `@eslint/eslintrc` son de la plantilla de Nest y no se usan.
- El token lleva `role: 'admin'`, que no comprueba nadie desde que no hay modo invitado.

**Hecho:** quitados los cinco SVG, las cinco dependencias y el `role` del token.

---

## Orden sugerido

1. **2.1** intermediario sin rutas `auth/*` (rápido y es lo único de seguridad con algo de peso).
2. **1.1** recordatorios: decidir A, B o C.
3. **2.2**, **3.1**, **3.3** y **4** juntos (pequeños).
4. **3.2** si llega a pasar.
