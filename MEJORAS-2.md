# Mejoras propuestas (2.ª revisión) — Sistema Salud

Revisión de `web-app` y `api-app` después de completar [MEJORAS.md](MEJORAS.md). Ordenadas por prioridad.

---

## 1. Seguridad (prioridad alta)

### 1.1 Dependencias con vulnerabilidades conocidas
`npm audit --omit=dev` (solo dependencias que llegan a producción):

| Proyecto | Críticas | Altas | Moderadas | Paquetes principales |
|---|---|---|---|---|
| `web-app` | 1 | 6 | 2 | `next` (crítica), `zod`, `postcss`, `sharp`, `js-cookie`, `next-intl` |
| `api-app` | 1 | 7 | 3 | `proxy-addr` (crítica), `@nestjs/core`, `@nestjs/platform-express`, `body-parser`, `multer` |

- Actualizar Next.js y NestJS a la última versión menor/parche y volver a pasar la CI.
- Añadir **Dependabot** (`.github/dependabot.yml`) para recibir PR automáticas de actualizaciones de seguridad.
- Añadir `npm audit --omit=dev --audit-level=high` a la CI para que avise si aparecen nuevas.

### 1.2 Login sin límite de intentos
`POST /auth/login` acepta intentos ilimitados: se puede probar contraseñas por fuerza bruta.
- Añadir `@nestjs/throttler` (p. ej. 5 intentos por minuto por IP) en el login.
- Mismo límite en la ruta `/api/auth/login` de la web, que es la que se usa de verdad.

### 1.3 Cabeceras de seguridad
La web no envía cabeceras de seguridad. Añadir en `next.config.ts`:
`Content-Security-Policy`, `X-Frame-Options: DENY` (o `frame-ancestors`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.

### 1.4 Datos de salud en la caché tras cerrar sesión
El service worker guarda la última versión de la página para el modo sin conexión. Al **cerrar sesión**, esa copia (con datos de salud) sigue en el dispositivo.
- Al cerrar sesión, borrar las cachés del service worker (`caches.delete`) y la cola de pendientes si pertenece a la sesión cerrada.
- Versionar la caché (`vitalai-v1` está fijo) con el id del build, para que no se sirvan páginas antiguas tras un despliegue.

### 1.5 Sesión de 1 día sin renovación
El JWT caduca a las 24 h y no se renueva: en mitad del uso puede caducar y obliga a volver a entrar. Valorar un token más corto con renovación automática, o renovar la cookie en cada visita mientras siga siendo válida.

---

## 2. API

### 2.1 Varias conexiones a la base de datos
Hay **cuatro** clientes de Prisma independientes: `SupabaseRepository` (registrado dos veces, en `AuthModule` y `HealthModule`), `SettingsRepository` y `OptionsService` (`new PrismaClient()`). Cada uno abre su propio pool de conexiones; en Vercel (serverless) esto agota rápido las conexiones de Supabase.
- Crear un único `PrismaService` global y que todos los repositorios lo inyecten.

### 2.2 Código y tablas sin uso
- **Tabla `DailyBriefing`**: quedó de la integración con Gemini, ya eliminada. Crear una migración que la borre (después de exportar los datos si se quieren conservar).
- **Tablas `ContextOption` / `LocationOption`** y endpoints `/options/*`: la web ya usa las opciones como constantes. O se eliminan, o la web vuelve a leerlas de la API (no las dos cosas).
- **Campos `severity` y `medication`** de `HealthEvent`: nunca se rellenan desde la web.
- `console.warn` en `HealthService` cuando la SpO₂ es < 90: no sirve para nada en producción; usar el `Logger` de Nest o quitarlo.

### 2.3 Listas duplicadas en tres sitios
Las claves de contexto y lugar (`exercise`, `drainage`…) están en `web-app/src/lib/options.ts`, en el DTO de la API (`create-metric.dto.ts`) y en `prisma/seed.ts`. Lo mismo pasa con los umbrales por defecto (web y API). Si cambia una, hay que acordarse de las otras.
- Crear un paquete compartido (`packages/shared`) con tipos, listas y valores por defecto, o al menos un test que compruebe que coinciden.

### 2.4 Sin paginación
`GET /metrics` devuelve **todos** los registros (ahora ~290) y la web los pinta todos en la tabla. Con los años serán miles.
- API: paginación por cursor o por fecha.
- Web: paginación o "cargar más" en la tabla (la constante `METRICS_LIMIT = 90` existe pero no se usa).

### 2.5 `npm run start:prod` no funciona
Apunta a `dist/main`, pero el build genera `dist/src/main.js`. En Vercel no afecta (usa `src/main.ts`), pero el script está roto.

---

## 3. Experiencia de usuario

### 3.1 Historial difícil de recorrer
- Filtros en la tabla del historial: por rango de fechas, por tipo de medida, solo registros en aviso/alerta.
- Buscar en las notas.

### 3.2 Exportación incompleta
CSV/XML solo exportan métricas. Añadir los **eventos** y una exportación completa (copia de seguridad en JSON) para llevar al médico o restaurar datos.

### 3.3 Pantalla de umbrales
- Mostrar quién y cuándo se cambiaron por última vez (`updatedAt` ya existe en la tabla `Setting`).
- Avisar antes de salir de la pantalla con cambios sin guardar.

### 3.4 Instalación como app (PWA)
- `manifest.ts`: la descripción es `"SIS"`; poner una real y traducida.
- Solo hay un icono SVG: iOS y algunos Android necesitan iconos PNG (192 y 512 px) y `apple-touch-icon`.
- `start_url: '/'` siempre abre en castellano; usar el idioma con el que se instaló.

### 3.5 Avisos por notificación
Ahora los avisos solo son visuales. Opcional: notificación (push o correo) cuando un registro entra en alerta, configurable desde Umbrales.

---

## 4. Calidad de código

### 4.1 Traducciones sin usar
22 claves de `messages/es.json` y `ca.json` no se usan en el código (restos de la IA y de versiones antiguas): `Form.aiButtonLabel`, `Form.aiScanning`, `Toast.analysisSuccess`, `HomePage.newRecord`, `History.confirmDelete`… Borrarlas y añadir un test que falle si quedan claves sin usar o si `es` y `ca` no tienen las mismas.

### 4.2 Mensajes de validación sin traducir
Los mensajes de error de `lib/schemas.ts` están fijos en castellano ("Formato inválido (Ej: 120/80)", "Selecciona un tipo"…). En catalán se ven en castellano. Usar claves de traducción.

### 4.3 README desactualizado
El `README.md` dice "Next.js 15", no menciona la API intermediaria, las cookies, el modo sin conexión, los umbrales ni los tests. Actualizarlo con: arquitectura, cómo arrancar en local, variables de entorno, cómo ejecutar los tests y cómo desplegar.

### 4.4 Componentes grandes
`HistoryTableView.tsx` (431 líneas) y `MetricChart.tsx` (~470) siguen siendo grandes. Separar la fila de evento, la fila de métrica y la cabecera en componentes propios.

---

## 5. Operación

### 5.1 Sin monitorización de errores
Si algo falla en producción, solo queda en los logs de Vercel. Añadir un servicio de errores (Sentry o similar) en web y API.

### 5.2 Copias de seguridad
Comprobar que Supabase tiene activadas las copias de seguridad automáticas y documentar cómo restaurar. Es el único lugar donde viven los datos de salud.

### 5.3 Migraciones manuales
Las migraciones de Prisma se aplican a mano (`npx prisma migrate deploy`). Añadir un paso en la CI de `main` (o un comando documentado) para no olvidarlo en futuros cambios de base de datos.

---

## Orden sugerido

1. **1.1** dependencias + Dependabot (lo más urgente: hay vulnerabilidades críticas).
2. **1.2** límite de intentos en el login y **1.3** cabeceras de seguridad.
3. **1.4** limpiar la caché al cerrar sesión.
4. **2.1** un solo cliente de Prisma y **2.2** limpieza de tablas y código sin uso.
5. **4.1** + **4.2** traducciones, **4.3** README.
6. **2.4** paginación y **3.x** mejoras de experiencia de usuario.
7. **5.x** monitorización y copias de seguridad.
