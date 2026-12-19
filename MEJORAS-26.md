# Mejoras — vigésimo sexta revisión: base de datos ficticia en local

Objetivo: programar y probar sin tocar los datos de salud reales, con una base de datos de mentira que se crea y se borra en segundos.

**Estado:** las 5 fases hechas (19 dic 2026). Ver el punto 11.

**Punto de partida (19 dic 2026):**
- En el ordenador solo hay un `api-app/.env`, y la API, las migraciones, las copias y los scripts (`profile`, `device`, `restore`) lo leen todos. Si apunta a Supabase, programar en local es trabajar sobre producción.
- Una migración nueva se estrena directamente en la base real.
- Las pruebas de navegador usan una API simulada (`web-app/e2e/mock-api.mjs`). Ninguna prueba pasa por una base de datos de verdad.
- Docker ya está instalado en el equipo.

**La idea:** un Postgres en Docker, solo la base. La API y la web siguen arrancando igual que ahora.

---

## 1. Por qué Docker

| Opción | A favor | En contra |
|---|---|---|
| **Postgres en Docker** (elegida) | Gratis, sin conexión, misma versión que Supabase, sirve también en la CI | Docker Desktop tiene que estar abierto |
| `prisma dev` | Postgres local sin Docker | Más nuevo y menos parecido a la base real |
| Supabase CLI | Supabase entero en local | También usa Docker y pesa mucho; de Supabase solo usamos Postgres y el programador de tareas |
| Neon o un segundo Supabase | Accesible desde Vercel | Otra cuenta y otras claves que mantener |

## 2. Qué base usa cada cosa

**La base la decide el archivo de configuración, no la rama de git.** En local se usa siempre la ficticia, se esté en la rama que se esté.

| Archivo | Base | Lo usan |
|---|---|---|
| `.env` (el de ahora, **no se toca**) | La real | La copia diaria programada, `backup`, `restore`, `profile`, `device` y `prisma migrate deploy` |
| `.env.local` (nuevo, lo crea `db:up`) | La ficticia | `start:dev` y los comandos `db:*` |
| Variables de Vercel | La real | Producción, sin cambios |

- **`.env` se queda como está** por la copia de seguridad: la tarea de las 20:00 lo lee. Si pasara a apuntar a la base ficticia, se guardarían datos de mentira sin que nada avisara.
- **Los dos archivos no se mezclan.** Con `.env.local` no se lee nada de `.env`, así que la API local no tiene las claves de notificaciones y no puede avisar a móviles reales.
- **Sin respaldo silencioso:** si falta `.env.local`, `start:dev` se para y dice que se ejecute `npm run db:up`. Nunca usa la base real por su cuenta.
- `.env.local` ya está en `api-app/.gitignore`. Sus valores son de mentira; el `JWT_SECRET` se genera al azar.

## 3. Comandos

Desde `api-app`:

| Comando | Qué hace |
|---|---|
| `npm run db:up` | Arranca la base, crea `.env.local` si falta, aplica las migraciones y, si está vacía, mete los datos ficticios |
| `npm run db:down` | La para. Los datos se conservan |
| `npm run db:reset` | La borra y la deja como nueva |
| `npm run db:migrate -- --name <nombre>` | Crea una migración y la prueba en la base ficticia. Con `--create-only` solo la escribe |
| `npm run start:dev` | Como ahora, pero con la base ficticia |
| `npm run start:real` | La API local con la base real. Muestra un aviso al arrancar |

**Seguro contra errores:** los comandos `db:*` comprobarán que la dirección es `localhost` o `127.0.0.1` y, si no, se negarán a funcionar. Con su propia prueba.

## 4. La base en Docker

`docker-compose.yml` en la raíz:
- Imagen oficial de Postgres, **con la misma versión mayor que Supabase** (se mira con `select version()`, solo lectura).
- Puerto **5433**, para no chocar con otro Postgres, y abierto solo a este ordenador (`127.0.0.1`).
- Un volumen para que los datos sobrevivan al apagar.
- Comprobación de salud, para que `db:up` espere a que esté lista.

**Lo que no tendrá:** `pg_cron`, `pg_net` ni Vault. Solo los usan los recordatorios automáticos, que se activan a mano con `reminders-cron.sql`, no con las migraciones. En local se prueban llamando a `POST /notifications/reminders/run`.

## 5. Datos ficticios

Un script (`api-app/scripts/seed.ts`). Siempre salen los mismos datos, con fechas relativas a hoy para que las gráficas de 7, 30 y 90 días tengan contenido.

| Qué | Para probar |
|---|---|
| Cuenta administradora con todos los módulos | Todo |
| Cuenta «lectora» y cuenta «editora» en un perfil | Permisos y perfiles compartidos |
| Perfil completo: unos 6 meses de todas las medidas | Gráficas, informe, exportación, historial largo |
| Perfil recién creado, sin registros | Pantallas vacías |
| Valores en aviso y en alerta, una bajada de peso y una subida de CA-125 | Los tres tipos de aviso de Umbrales |
| Dos medidas propias, una archivada, y tipos de evento propios | Ajustes → Tipos y medidas |
| Eventos, notas y registros de distintos orígenes (a mano, aparato, base) | Historial y filtros |

- **Nada sale de la base real.** Ni nombres, ni correos, ni valores: todo inventado.
- Correos con el dominio `example.com`. Las contraseñas irán en el README: solo valen para la base local.

## 6. Migraciones

El orden nuevo:

1. `npm run db:migrate` la crea y la prueba en la ficticia.
2. Se prueba la app en local.
3. Copia de seguridad y `npx prisma migrate deploy` en la real, a mano, como hasta ahora.

## 7. CI

Un trabajo nuevo en GitHub con un Postgres vacío: aplica todas las migraciones desde cero, comprueba que coinciden con `schema.prisma` y mete los datos ficticios. Detecta una migración rota **antes** de llegar a la base real. No necesita ningún secreto.

## 8. Orden

1. **Base y configuración:** `docker-compose.yml`, `.env.local`, comandos `db:*` y el seguro. Comprobar que las 23 migraciones se aplican desde cero.
2. **Datos ficticios.**
3. **`start:dev` pasa a la base ficticia** y aparece `start:real`.
4. **CI.**
5. **README:** la puesta en marcha en local y el orden de las migraciones.

**Se da por hecho cuando:** en una carpeta recién clonada, `npm install`, `npm run db:up` y `npm run start:dev` dejan la app funcionando con datos, sin escribir ninguna clave; y la copia programada sigue guardando la base real.

## 9. Riesgos

- **Las migraciones nunca se han probado desde cero, que sepamos.** Alguna puede contar con datos que ya estaban. Si una falla **no se edita**, porque ya está aplicada en la real y Prisma detectaría el cambio: se busca otra salida y se consulta antes.
- **`npx prisma migrate dev` a secas seguirá apuntando a la base real**, porque lee `.env`. Hay que usar `npm run db:migrate`. Ver el punto 10.
- **Al cambiar de base hay que volver a iniciar sesión**, y la huella registrada en local deja de valer.

## 10. Por decidir

1. **¿Bloquear `prisma migrate dev` y `migrate reset` contra la base real?** Recomiendo que sí, en `prisma.config.ts`: son los que pueden borrar datos. `migrate deploy` y `migrate status` seguirían igual.
2. **¿Pasar algunas pruebas de navegador por la API y la base de verdad?** Recomiendo dejarlo para otra revisión: más fiables, pero más lentas.
3. **¿Una base en la nube para las versiones de prueba de Vercel?** La de Docker solo existe en este ordenador. Recomiendo no hacerlo hasta que haga falta.

## 11. Cómo va

**Fase 1 (hecha):** `docker-compose.yml` (Postgres 17, como la real), `.env.local` creado por `db:up`, comandos `db:up`, `db:down`, `db:reset` y `db:migrate`, y el bloqueo en `prisma.config.ts`. Las 23 migraciones se aplican desde una base vacía y coinciden con `schema.prisma`.

- **Bloqueado contra la base real:** `migrate dev`, `migrate reset`, `db push` y `db execute`. `migrate deploy` y `status` funcionan como antes.
- **`db:migrate` no usa `migrate dev`.** Este prueba las migraciones en una base temporal sin la tabla `_prisma_migrations`, y la de Row Level Security (`20261203100000`) la toca: falla. No se puede editar porque ya está aplicada en la real. En su lugar se genera el SQL comparando la base local con `schema.prisma`, y a las tablas nuevas se les activa Row Level Security.
- **Para la fase 4:** la CI no puede usar tampoco una base temporal; le vale aplicar las migraciones desde cero y comparar.

**Fase 2 (hecha):** `db:up` mete los datos ficticios si la base está vacía (`api-app/scripts/seed-data.ts`): 181 días de registros de «Rosa Ejemplo», 18 eventos, tres medidas propias (una archivada), una base de prueba y un «Perfil nuevo» vacío. Entran `admin@example.com`, `editora@example.com` y `lector@example.com`, con la contraseña `vitalai-local`. Comprobado entrando con una API contra esa base.

- **Las fechas se fijan al crear los datos.** Si pasan semanas, `npm run db:reset` los pone al día.

**Fase 3 (hecha):** `start:dev`, `start` y `start:debug` usan la base ficticia; `start:real` usa la real y lo avisa. La API lee solo el archivo que indica `ENV_FILE`; sin él (Vercel, `start:prod`) sigue como antes. Si falta `.env.local` o la base no responde, se para y dice qué hacer. Una API ya en marcha hay que pararla y volver a arrancarla.

**Fase 4 (hecha):** trabajo «Migraciones desde cero» en `.github/workflows/ci.yml`: Postgres 17 vacío, `migrate deploy`, comparación con `schema.prisma` y datos ficticios. En cada push a `main` y `dev` y en cada pull request.

**Fase 5 (hecha):** puesta en marcha en local, las dos bases y el orden de las migraciones en el README.
