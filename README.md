# Vitalai

Aplicación para registrar y seguir mediciones de salud: tensión, pulso, oxígeno (SpO₂), peso, glucosa, temperatura, composición corporal, análisis de laboratorio y medidas propias, además de eventos como sesiones de quimioterapia o visitas médicas. Se apuntan a mano, se importan de un PDF de análisis o las envía sola una base en casa (una Raspberry Pi, una placa ESP32 o un móvil Android). Colorea cada valor según unos umbrales configurables (aviso / alerta), dibuja gráficas, funciona sin conexión, se puede instalar como app y puede enviar notificaciones push cuando se registra un valor en alerta.

En el móvil o el ordenador se puede [entrar con la huella](#entrar-con-huella) (opcional).

Está en castellano y catalán. Los datos de salud son privados: sin sesión solo se ve la pantalla de login, y la API rechaza cualquier lectura sin sesión. Ver [PRIVACIDAD.md](PRIVACIDAD.md).

## Arquitectura

```
Navegador ──► web-app (Next.js, Vercel) ──► api-app (NestJS, Vercel) ──► PostgreSQL (Supabase)
               │  /api/backend/*  (intermediario)
               │  /api/auth/*     (login y logout)
               └─ service worker (sin conexión y notificaciones)

Dispositivos Bluetooth ──► base-app (Raspberry Pi), esp32-app (placa ESP32) o movil-app (Android) ──► api-app
```

- **web-app**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, componentes de shadcn/ui, Recharts para las gráficas y next-intl para los idiomas.
  - **Sesión**: el JWT de la API se guarda en una cookie `httpOnly`; el navegador nunca lo ve. Todas las llamadas a la API pasan por `/api/backend/*`, que añade el token. La sesión se renueva sola al pasar la mitad de su duración, hasta 90 días después de haber entrado.
  - **Sin conexión**: el service worker (`public/sw.js`) guarda las páginas visitadas; los registros creados sin conexión quedan en una cola y se envían al volver la conexión.
  - **Umbrales**: se guardan en la API y se aplican en la web para colorear cada valor.
- **api-app**: NestJS 12 (módulos ES), Prisma 7 con el adaptador `pg`, en capas `presentation` → `business` → `persistence`. Las reglas entre capas se comprueban con dependency-cruiser (`npm run arch:check`).
  - Módulos: `auth` (sesión, contraseña y huellas), `health` (mediciones, eventos y análisis), `settings` (umbrales, medidas y listas propias, y plantillas de informe), `profiles` (perfiles y accesos), `devices` (bases en casa), `notifications` (avisos y recordatorios), `admin` (cuentas). Los permisos están en `permissions`.
  - Al guardar una medición nueva fuera de rango, avisa a los dispositivos suscritos con web-push.
- **base-app**: Python, para una Raspberry Pi. Lee los dispositivos Bluetooth de casa y envía las mediciones a un perfil con su propio token. Ver [base-app/README.md](base-app/README.md).
- **esp32-app**: el mismo programa en C++ para una placa ESP32-S3, en pruebas. Se instala y se enlaza desde la web. Ver [esp32-app/README.md](esp32-app/README.md).
- **movil-app**: «Vitalai Base», en Kotlin: un móvil Android que hace lo mismo que la Raspberry. Se descarga desde la web. Ver [movil-app/README.md](movil-app/README.md).

Algunas listas y reglas existen en los dos proyectos (claves de contexto y lugar, umbrales por defecto, cálculo de estados). Un test de la web (`src/lib/shared-with-api.test.ts`) comprueba que coinciden.

## Puesta en marcha en local

Requisitos: **Node.js 26** (hay un `.nvmrc`) y **Docker Desktop** abierto. En local se usa una base de datos ficticia: no hace falta ninguna clave ni acceso a la base real.

### API (`api-app`, puerto 3000)

```bash
cd api-app
npm install            # genera también el cliente de Prisma
npm run db:up          # base ficticia con datos
npm run start:dev
```

Cuentas de la base ficticia (contraseña `vitalai-local`, solo vale en local):

| Cuenta | Qué puede hacer |
|---|---|
| `admin@example.com` | Todo, también administrar cuentas |
| `editora@example.com` | Apuntar y cambiar en «Rosa Ejemplo» |
| `lector@example.com` | Solo ver |

### Las dos bases

La base la decide el comando, **no la rama de git**.

| Comando | Base | Configuración |
|---|---|---|
| `npm run start:dev`, `start`, `start:debug` | Ficticia (Postgres en Docker, puerto 5434) | `.env.local`, lo crea `db:up` |
| `npm run start:real` | La real | `.env` |
| `backup`, `restore`, `profile`, `device`, `prisma migrate deploy` | La real | `.env` |

| Comando | Qué hace |
|---|---|
| `npm run db:up` | Arranca la base, aplica las migraciones y, si está vacía, mete los datos ficticios |
| `npm run db:down` | La para; los datos se conservan |
| `npm run db:reset` | La borra y la deja como nueva (también pone las fechas al día) |
| `npm run db:migrate -- --name <nombre>` | Crea una migración y la prueba en local |

`prisma migrate dev`, `migrate reset`, `db push` y `db execute` están **bloqueados** contra una base que no sea local ([local-db-guard.ts](api-app/scripts/local-db-guard.ts)).

Los recordatorios automáticos no se disparan en local (los lanza Supabase); se prueban con `POST /notifications/reminders/run`.

### Base real

Variables en `api-app/.env`:

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Conexión de la app (en Supabase, la del *pooler*). |
| `DIRECT_URL` | Conexión directa, para las migraciones. |
| `JWT_SECRET` | Clave para firmar las sesiones. |
| `JWT_EXPIRES_IN` | Duración de la sesión (por defecto `1d`). |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Notificaciones push. Sin ellas, las notificaciones quedan desactivadas. Se generan con `npx web-push generate-vapid-keys`; `VAPID_SUBJECT` es la URL de la web o un `mailto:`. |
| `CLIENT_IP_SECRET` | Clave compartida con la web (la misma variable en los dos proyectos). Con ella, la API cuenta los intentos de login por la IP real del usuario, que la web le envía; sin ella cuenta por la IP del servidor de la web (todos los usuarios juntos). Cualquier cadena larga aleatoria. |
| `WEBAUTHN_ORIGIN`, `WEBAUTHN_RP_ID` | [Entrar con huella](#entrar-con-huella): la dirección de la web (`https://…`, sin barra final) y su dominio (sin `https://`). En local no hacen falta (valen `http://localhost:3001` y `localhost`); en producción, sin ellas la huella queda desactivada. |
| `CRON_SECRET` | Clave que exige `POST /notifications/reminders/run` (la lanza la base de datos; ver [Recordatorios](#recordatorios)). Sin ella, los recordatorios quedan desactivados. Una cadena larga aleatoria, p. ej. `openssl rand -hex 32`. |

### Web (`web-app`, puerto 3001)

```bash
cd web-app
npm install
npm run dev -- -p 3001
```

Variables en `web-app/.env.local`:

| Variable | Para qué |
|---|---|
| `API_URL` | URL de la API, usada solo desde el servidor (por defecto `http://localhost:3000`). |
| `CLIENT_IP_SECRET` | La misma clave que `CLIENT_IP_SECRET` de la API (ver arriba). Opcional. |

El service worker solo se registra en modo producción. Para probar la instalación como app o las notificaciones en local: `npm run build && npx next start -p 3005`.

## Tests

| Proyecto | Comando | Qué cubre |
|---|---|---|
| web-app | `npm test` | Lógica y componentes (Vitest + Testing Library). |
| web-app | `npm run test:e2e` | Flujos completos en Chromium (Playwright) contra una API simulada (`e2e/mock-api.mjs`). Hace falta `npm run build` antes. |
| web-app | `npm run typecheck`, `npm run lint` | Tipos y estilo. |
| api-app | `npm test` | Servicios y reglas (Vitest). |
| api-app | `npm run arch:check` | Reglas entre capas. |
| api-app | `npm run check:restore` | Una copia de seguridad se recupera entera, en dos bases temporales. Hace falta `npm run db:up`. |
| base-app | `python -m unittest discover -s tests -t .` | La Raspberry, sin Bluetooth real. |
| esp32-app | `python tests/comparar.py` | Decide lo mismo que la Raspberry. Usa `g++` o Docker. |
| movil-app | `./gradlew testDebugUnitTest lintDebug` | La app Android, sin Bluetooth real. |

La CI de GitHub Actions (`.github/workflows/ci.yml`) ejecuta todo esto en cada push y en cada PR, además de compilar el programa de la ESP32 y de `npm audit` de las dependencias de producción. Dependabot propone actualizaciones de todos los proyectos menos la ESP32, que lleva sus versiones fijas en `platformio.ini`.

El estado del proyecto, lo que falta y el mantenimiento están en [ESTADO.md](ESTADO.md).

## Permisos y módulos

Son dos cosas separadas; una petición tiene que pasar las dos.

- **Permisos** (quién puede hacer qué según su papel en un perfil, o ser administrador): con [CASL](https://casl.js.org). Todas las reglas están en [`api-app/src/permissions/abilities.ts`](api-app/src/permissions/abilities.ts).
- **Módulos** (qué partes de la app tiene activadas cada cuenta): `ModuleGuard` y `@RequireModule` en la API, `useHasModule` en la web.

Para añadir o cambiar un permiso:

1. La regla, en `abilities.ts` (es el único sitio), y su fila en la tabla de `abilities.spec.ts`.
2. En la API, cada ruta declara lo que hace: `@CheckAbility('update', 'Profile')`, con `AbilityGuard`. Sin declararlo no deja pasar a nadie. Añadir la ruta a `permissions.http.spec.ts`.
3. En la web: `npm run sync:permissions` (copia las reglas; un test falla si las copias difieren) y preguntar con `useAbility()` o `abilityFor(role)`.
4. Actualizar la tabla de [PRIVACIDAD.md](PRIVACIDAD.md).

La web solo oculta botones: quien decide de verdad es la API.

## Entrar con huella

Opcional. Usa *passkeys* (WebAuthn, con [SimpleWebAuthn](https://simplewebauthn.dev)): huella, cara o PIN del dispositivo. La contraseña sirve siempre.

- Se activa en **Ajustes → Cuenta**, en cada dispositivo y por cada cuenta. Después el login ofrece «Entrar con huella» y la app la pide al abrirse (se puede quitar en Ajustes).
- En el bloqueo, «Entrar con contraseña» cierra la sesión solo en ese dispositivo.
- Si se quita una huella desde otro dispositivo, el que la tenía lo detecta al abrir con conexión y, si estaba bloqueado, pide la contraseña.
- Va ligada al dominio de `WEBAUTHN_RP_ID`: no funciona en los *previews* de Vercel y, si cambia la dirección de la web, hay que activarla de nuevo.
- En local: `http://localhost:3001` (no la IP del equipo), con Windows Hello o equivalente.
- Tests: la API usa un sensor de mentira (`src/auth/testing-authenticator.ts`); los de extremo a extremo, el autenticador virtual de Chromium.
- Restablecer una contraseña desde la administración (o con el script local de emergencia) borra las huellas de la cuenta y cierra sus sesiones.

## Despliegue

Los dos proyectos se despliegan en **Vercel** desde GitHub: cada push a `dev` crea un *preview* y cada push a `main` despliega producción. En Vercel hay que configurar las mismas variables de entorno que en local (en la web, `API_URL` apunta a la API de producción).

### Dependencias de la API en Vercel

La API es ESM y el entorno de Vercel no permite que un paquete CommonJS cargue otro ESM con `require`. Un paquete CommonJS que dependa de NestJS 12 (por ejemplo `@nestjs/throttler`) funciona en local pero falla en Vercel con `ERR_REQUIRE_ESM`. Antes de añadir una dependencia a la API, comprobar su formato y probar el *preview*.

## Operación

### Errores en producción

No hay servicios externos de errores, para que los datos de salud no salgan de Vercel y Supabase. Los errores inesperados se escriben en los logs de Vercel como una línea JSON con `"level":"error"`, el origen (`"source":"api"` o `"web"`), el método, la ruta, el tipo de error y la traza. **Nunca** incluyen el cuerpo ni los parámetros de la petición.

- Para verlos: Vercel → proyecto → **Logs**, y buscar `"level":"error"`.
- Si la web falla al mostrar una página, se ve una pantalla de error con un **código**; ese código (`digest`) aparece en la línea del log correspondiente.
- La API responde `Error interno` sin detalles en los errores no previstos (500).

### Copias de seguridad

Supabase solo hace copias automáticas descargables en los planes de pago. Comprueba tu plan en Supabase → **Database → Backups**. Además, desde `api-app`:

```bash
npm run backup                                    # copia completa en api-app/backups/ (fuera de git)
npm run restore -- backups/backup-....json        # muestra qué restauraría, sin cambiar nada
npm run restore -- backups/backup-....json --confirm
```

Un perfil concreto (por ejemplo, si un familiar deja de usar la app):

```bash
npm run profile -- list                  # perfiles, sus miembros y cuántos datos tienen
npm run profile -- export <id>           # sus datos en api-app/backups/
npm run profile -- delete <id> --yes     # lo exporta y después lo borra con todos sus datos
```

#### Copia automática, cifrada y fuera del equipo

1. En `api-app/.env`:
   ```
   BACKUP_DIR="G:/Mi unidad/Copias Vital.ai"
   BACKUP_PASSWORD="una frase larga de al menos 12 caracteres"
   ```
   **Guarda la contraseña también fuera de este equipo** (gestor de contraseñas o en papel): sin ella las copias no se pueden recuperar.
2. Prueba a mano con `npm run backup` y comprueba que aparece el archivo `.json.enc`.
3. Crea la tarea diaria: `powershell -ExecutionPolicy Bypass -File scripts\schedule-backup.ps1`.

Se hace a las 20:00 (o en cuanto se encienda el equipo) y al iniciar sesión. Se conserva la última de cada día durante 30 días y, de antes, la última de cada mes. Si falla, muestra un aviso de Windows; el motivo queda en `api-app/backups/backup.log`. Para ver el aviso sin hacer ninguna copia: `powershell -ExecutionPolicy Bypass -File scripts\run-backup.ps1 -Command "exit 1"`. Para recuperar una: `npm run restore -- "G:/Mi unidad/Copias Vital.ai/vitalai-....json.enc"` (y después con `--confirm`).

**Si el equipo está apagado no hay copia ni aviso de Windows.** Por eso cada copia guardada en `BACKUP_DIR` apunta su fecha en la base de datos (tabla `backup_state`, solo la fecha):

- Si pasan más de 3 días, llega una notificación a los dispositivos de los administradores que las tengan activadas, entre las 9 y las 22 h. Se repite cada 3 días hasta que haya otra. La envía el mismo programador que los [recordatorios](#recordatorios): sin él, no hay aviso.
- La fecha se ve siempre en **Ajustes → Cuenta → Copia de seguridad** (solo administradores).

Sobre las copias:

- La copia incluye mediciones, eventos, umbrales, suscripciones de notificaciones y el usuario (con la contraseña cifrada). Guárdala en un sitio seguro, fuera del repositorio.
- La restauración **solo añade** lo que falta; los registros que ya existen (mismo id) no se tocan. Para volver exactamente al estado de la copia, primero hay que vaciar las tablas.
- El botón **JSON** del historial descarga también una copia de los datos (sin usuarios), útil como copia rápida desde el móvil.

### Recordatorios

La propia base de datos llama cada 5 minutos a la API (`pg_cron` y `pg_net` de Supabase), que envía el recordatorio si toca (días, hora y minuto en Ajustes → Notificaciones; hora de Madrid). La API avisa *a partir de* la hora elegida, como mucho una vez al día.

Para activarlo (una sola vez):

1. En Supabase → **Integrations → Vault → Secrets**, crear dos secretos:
   - `reminder_api_url`: dirección de la API de producción, sin barra final.
   - `cron_secret`: la misma clave que la variable `CRON_SECRET` de la API en Vercel.
2. Pegar [api-app/scripts/reminders-cron.sql](api-app/scripts/reminders-cron.sql) en **SQL Editor** y ejecutarlo.

Para comprobarlo, pasados unos minutos, en el SQL Editor:

```sql
select created, status_code, content, error_msg
from net._http_response order by created desc limit 5;
```

Lo normal es `200` con `{"sent":false}` (o `true` cuando envía). Un `401` indica que `cron_secret` no coincide con el de Vercel.

### Migraciones de la base de datos

1. Cambiar `prisma/schema.prisma` y crear la migración con `npm run db:migrate -- --name <nombre>`, que la prueba en la base ficticia. No usar `prisma migrate dev`: falla con la migración de Row Level Security.
2. Probar la app en local.
3. Hacer una copia (`npm run backup`) y aplicarla en la real con `npx prisma migrate deploy`.

La CI aplica además todas las migraciones sobre una base vacía y comprueba que coinciden con el esquema.

Las migraciones **no** se aplican solas: se aplican con `npx prisma migrate deploy` desde `api-app`.

- Si una migración **borra** columnas o tablas que usa el código actual: primero se despliega el código nuevo y después la migración.
- Si solo **añade**: se puede aplicar antes de desplegar.
- En cada push a `main`, la CI ejecuta `prisma migrate status` y falla si queda alguna sin aplicar. Para ello necesita el secreto `DIRECT_URL` en GitHub (Settings → Secrets and variables → Actions). Sin él, la comprobación se salta con un aviso.
