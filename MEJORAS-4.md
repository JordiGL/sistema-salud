# Mejoras — cuarta revisión

Revisión del código de la web y de la API, de la configuración (CI, Vercel, Supabase) y de las dependencias. MEJORAS.md, MEJORAS-2.md y MEJORAS-3.md están completas (el 4.4 de la tercera, descartado a propósito). Esta vez no se ha hecho una revisión visual con capturas.

---

## 1. Seguridad

### 1.1 Tablas de Supabase sin Row Level Security ✅
Ninguna migración activa RLS. Supabase publica el esquema `public` en su Data API (`https://<proyecto>.supabase.co/rest/v1/`); sin RLS, quien tenga la clave `anon` del proyecto puede leer y escribir las tablas, incluidas `health_metrics` y `User` (con los hashes de contraseña). La app no usa esa clave ni la publica, así que hoy no hay una vía conocida, pero es la protección que Supabase da por supuesta (su "Security Advisor" lo marca como error).

Arreglo: una migración con `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` en todas las tablas y sin políticas. Prisma entra con el usuario `postgres`, que se salta RLS, así que la app no cambia. Alternativa o complemento: desactivar la Data API en los ajustes del proyecto.

**Hecho:** migración `20261203100000_enable_row_level_security`, con RLS en las siete tablas (también `_prisma_migrations`, que Prisma crea en `public`) y sin políticas. Se aplica a mano con `npx prisma migrate deploy` desde `api-app`. Para comprobarlo después: en Supabase, Advisors → Security Advisor no debe marcar "RLS disabled in public", y la app debe funcionar igual.

### 1.2 El límite de login de la API es global, no por IP ✅
El navegador no llama a la API: el login pasa por `/api/auth/login` de la web. La API ve la IP del servidor de Vercel de la web, no la del usuario, así que el límite de 10 por minuto (5.2 de MEJORAS-3) lo comparten todos. Quien haga 10 intentos fallidos en un minuto deja al resto sin poder entrar durante ese minuto.

Arreglo: que la web envíe la IP del usuario en una cabecera y que la API la use solo si la petición trae además un secreto compartido (el mismo patrón que `CRON_SECRET`); las llamadas directas a la API siguen contando por su propia IP. Más sencillo, aunque menos fino: contar por email además de por IP.

**Hecho:** la web envía `X-Client-IP` y `X-Client-IP-Secret` al hacer login; la API solo usa esa IP si la clave coincide con su variable `CLIENT_IP_SECRET` (comparación en tiempo constante, ayudante común con `CRON_SECRET` en `common/secret.ts`). Sin la variable en alguno de los dos lados, todo sigue como antes: cuenta por la IP del servidor de la web. Para activarlo hay que crear `CLIENT_IP_SECRET` con el mismo valor en los proyectos de Vercel de la web y de la API, y volver a desplegar.

### 1.3 La API acepta campos que no existen ✅
`ValidationPipe` no tiene `whitelist`. Un campo desconocido en un POST o PATCH llega a Prisma, que falla con un 500 (y queda registrado como error); un campo que sí existe en la tabla pero no en el DTO, como `id`, se guarda tal cual.

Arreglo: `new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true })` en `app.setup.ts` y quitar los `@UsePipes(new ValidationPipe(...))` repetidos del controlador.

**Hecho:** `whitelist` y `forbidNonWhitelisted` en `app.setup.ts` y quitados los `@UsePipes` del controlador. Un campo desconocido da ahora 400. La suscripción push del navegador lleva un `expirationTime` que antes se ignoraba: se ha añadido a su DTO para que no se rechace.

### 1.4 Validaciones que faltan en la API ✅
- `SignInDto` no tiene decoradores: un login sin `password` hace fallar a `bcrypt.compare` con un 500 en lugar de un 400.
- `createdAt` del registro es `@IsString()` en vez de `@IsDateString()`: una fecha mal escrita acaba en 500.
- `type` del evento admite cualquier texto; la web tiene la lista (`EVENT_TYPES`) y la API no.
- Las notas no tienen longitud máxima.
- Se puede crear un registro sin ningún valor (todos los campos son opcionales).
- La comprobación "sistólica mayor que diastólica" solo se hace al crear, no al editar.

**Hecho:** todo lo anterior. `SignInDto` con validación (un login sin contraseña da 400), `createdAt` como fecha ISO, `type` del evento limitado a la lista de la web (comprobada en `shared-with-api.test.ts`), notas de hasta 2000 caracteres, al menos una medición al crear (el formulario de la web lo avisa antes de enviar: `Validation.noValues`) y la tensión comprobada también al editar.

### 1.5 La sesión sigue valiendo después de cerrarla ✅
Cerrar sesión borra la cookie, pero el token sigue siendo válido hasta que caduca (1 día por defecto). Para una app personal es aceptable; si se quiere cerrar del todo, se puede guardar en `User` una "versión de sesión" que se incrementa al salir y comprobarla en `AuthGuard`. Prioridad baja.

**Hecho:** `User.sessionVersion` (migración `20261204100000_add_session_version`, que hay que aplicar **antes** de desplegar el código), `POST /auth/logout` y la comprobación en `AuthGuard`. La web llama a ese endpoint al cerrar sesión, y `/api/auth/expired` borra la cookie anulada en los demás dispositivos para que no haya bucle de redirecciones. Cerrar sesión la cierra en todos los dispositivos.

---

## 2. Datos

### 2.1 Un registro rechazado bloquea la cola sin conexión ✅
`flushPending` se detiene en el primer fallo para no perder nada, pero no distingue "sin red" de "la API lo rechaza" (400). Si un registro guardado sin conexión no pasa la validación, la cola se queda parada para siempre y los que van detrás nunca se envían. Arreglo: con un 4xx que no sea 401, sacar ese registro de la cola, avisar con un toast y seguir.

**Hecho:** solo cuentan como rechazo el 400 y el 422 (un 401, 404, 429 o 500 detiene la cola como antes). El registro rechazado no se borra: queda en `rejected_entries` del dispositivo hasta cerrar sesión, y el aviso, que no se cierra solo, muestra su fecha y sus valores.

### 2.2 Copias de seguridad manuales ✅
`npm run backup` funciona, pero depende de acordarse. El plan gratuito de Supabase no tiene copias recuperables a un momento dado. Opciones: una tarea programada de Windows que ejecute el backup cada semana en este equipo (no en GitHub Actions: el repositorio es público y la copia lleva datos de salud), o un aviso en Ajustes con la fecha de la última copia.

**Hecho:** con `BACKUP_DIR` y `BACKUP_PASSWORD` en `api-app/.env`, `npm run backup` guarda la copia cifrada (AES-256-GCM) en esa carpeta (Google Drive) y borra las sobrantes; `scripts/schedule-backup.ps1` crea la tarea diaria de Windows y `npm run restore` acepta las copias cifradas. Pasos en el README.

### 2.3 Páginas con datos guardadas en el dispositivo tras caducar la sesión ✅
El service worker guarda las páginas (que llevan los datos) para abrirlas sin conexión, y solo se borran al cerrar sesión con el botón. Si la sesión caduca sola, siguen en el dispositivo. Es el precio del modo sin conexión; se puede dejar documentado en PRIVACIDAD.md o vaciar la caché también cuando la API responde 401.

**Hecho:** la pantalla de login vacía la caché de páginas (con conexión), así que cubre la sesión caducada con la app abierta o cerrada. Los registros pendientes de enviar se conservan. Explicado en PRIVACIDAD.md.

---

## 3. Calidad de código

### 3.1 Restos del modo invitado ✅
Desde 1.1 de MEJORAS-3 los datos solo se ven con sesión: `page.tsx` siempre pasa `isAuthenticated`. Aun así quedan `isAdmin`, `isAuthenticated` y ramas "si no es admin" en 8 componentes (unas 36 referencias: Dashboard, Sidebar, MetricChart, HistoryBody, las vistas del historial y las tarjetas) y el comentario "se vuelve al modo invitado". Se pueden quitar.

**Hecho:** sin `isAdmin` ni `isAuthenticated`; la tabla bajo las gráficas usa `readOnly`. Se han borrado las traducciones del usuario invitado.

### 3.2 Comentarios rotos y antiguos ✅
- `web-app/src/proxy.ts` tiene comentarios con la codificación rota ("sesiÃ³n", "pÃ¡gina").
- Quedan comentarios de otras épocas: "MODIFICADO: …", "Relación C4 …", "(Solo para POST)", uno en catalán en `main.ts`.
- `@UseGuards(AuthGuard)` repetido en métodos de controladores que ya lo tienen a nivel de clase.

### 3.3 Piezas en el sitio equivocado ✅
- `AuthService` busca usuarios con `HealthRepository.findUserByEmail`: debería tener su propio `UserRepository` en `auth/persistence`.
- `RemindersService` consulta `PrismaService` directamente en lugar de pasar por un repositorio.
- La URL de la API se calcula en tres sitios de la web (`constants.ts`, `session.ts`, `proxy.ts`).
- `HealthService` repite el cálculo de `7d`/`30d` en métricas y eventos; y la interfaz `GetHistoryDto` está duplicada en el servicio y en los DTOs.

**Hecho:** `UserRepository` en `auth/persistence`; el recordatorio usa `HealthRepository.findLastMetricDate`; la URL de la API sale de `lib/api-url.ts` (y `api.ts` ya no tiene la rama de servidor, que no se usaba); un solo `rangeStart` y el DTO implementa la interfaz `HistoryFilters` del servicio.

### 3.4 CORS sin uso ✅
La API solo la llama el servidor de la web (y el programador de recordatorios); ningún navegador la llama directamente, así que `enableCors` y `ALLOWED_ORIGINS` sobran. Quitarlo deja más claro que la API no está pensada para el navegador.

**Hecho:** quitados `enableCors` y `ALLOWED_ORIGINS` (la variable de Vercel, si existe, se puede borrar).

---

## 4. Dependencias ✅

Sin vulnerabilidades (`npm audit` limpio en las dos). Pendiente:
- `@nestjs/cli` y `@nestjs/schematics` siguen en la 11 con NestJS 12: subir a la 12.
- Actualizaciones menores en la web (recharts, lucide-react, Playwright, tailwind-merge, @hookform/resolvers). Dependabot ya las propondrá.
- TypeScript 7, ESLint 10 y Prisma 8 (todavía RC): esperar; son cambios grandes.

**Hecho:** `@nestjs/cli` y `@nestjs/schematics` 12, que exigen TypeScript 6 en la API (con `"strict": false` para mantener las comprobaciones de antes), y actualizaciones menores en las dos. Quedan fuera TypeScript 7, ESLint 10, Prisma 8 y Next 16.5.

---

## Orden sugerido

1. **1.1** RLS en Supabase (una migración corta, la aplica el usuario).
2. **1.3** y **1.4** validación de la API (rápido, con tests).
3. **2.1** cola sin conexión.
4. **1.2** límite de login por IP real.
5. **3.1**, **3.2** y **3.3** limpieza.
6. **2.2** copias de seguridad, **3.4** CORS, **4** dependencias.
7. **1.5** y **2.3** si se quiere ir más allá.
