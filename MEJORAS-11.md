# Mejoras — undécima revisión: mediciones automáticas desde una base en casa

Objetivo: que las mediciones lleguen solas a Vitalai, sin que la persona que se mide tenga que usar un móvil ni una app.

La pieza central es una **base**: una Raspberry Pi Zero 2 W enchufada en casa, conectada al wifi. Lee los aparatos por Bluetooth y envía las mediciones a la API, al perfil de esa persona.

```
Aparato (Bluetooth) ──► Base (Raspberry Pi) ──► wifi ──► API Vitalai ──► perfil ──► web
```

**Estado de la prueba (10 dic 2026):**
- Raspberry Pi OS Lite de 64 bits instalado, con el nombre `vitalai-base` y Pi Connect activado.
- El Bluetooth funciona. Hubo que desbloquearlo con `rfkill`.
- La base ya lee el sensor de pulso **Coospo H6M** (banda de pecho) con el perfil Bluetooth estándar de frecuencia cardiaca.
- Pendiente de revisar: durante 30 s marcó siempre 87 bpm. Puede ser falta de contacto con la piel (ver el punto 3).

**Revisado el 14 dic 2026:** el plan se escribió antes de que existieran los perfiles, los permisos y los módulos. Esta versión lo adapta: la base envía a un perfil, se gestiona desde Perfiles y se resuelven los problemas de volumen y de hora que no estaban previstos.

---

## 1. La base y su perfil

Cada base envía las mediciones de **una persona**, es decir, de **un perfil**. Para la abuela se crea su perfil (o se usa el que ya tenga) y la base se da de alta en él.

- Nueva tabla `Device`: `id`, `profileId`, `name` («Casa de la abuela»), `tokenHash`, `createdById`, `createdAt`, `lastSeenAt`, `revokedAt`.
  - Al borrar el perfil, se borran sus bases (como el resto de sus datos).
- **Quién la gestiona:** el propietario y los editores del perfil. Los lectores la ven, pero no pueden añadirla ni revocarla.
  - Nuevo sujeto `Device` en `abilities.ts`, con su fila en `abilities.spec.ts`.
  - Las rutas nuevas, en `permissions.http.spec.ts`.
  - `npm run sync:permissions` en la web y actualizar la tabla de PRIVACIDAD.md (ver README, «Permisos»).

## 2. Cómo se identifica la base ante la API

No usará el usuario y la contraseña de la web. Tendrá su **propio token de dispositivo**.

- Se crea al dar de alta la base. Se muestra **una sola vez** para copiarlo en la base. En la base de datos solo se guarda su hash (SHA-256): el token es largo y aleatorio, así que no necesita un cifrado lento como una contraseña.
- El token **solo sirve para enviar mediciones a su perfil**. No permite leer el historial, borrar nada, cambiar ajustes ni escribir en otro perfil. Si se pierde o roban la Raspberry, basta con revocarlo y crear otro.
- Un guard propio (`DeviceAuthGuard`) solo para los endpoints de dispositivo.
- **Límite de peticiones:** con el mismo sistema que el login (`LoginRateLimiter`, guardado en la base de datos). **No** con `@nestjs/throttler`: falla en Vercel (ver README, «Dependencias de la API en Vercel»).

## 3. Endpoints de la base

### `POST /devices/metrics`

Con el token en `Authorization: Bearer …`. El perfil es el de la base: la petición no lo indica.

- Acepta **varias mediciones a la vez** (hasta 100). Así la base puede vaciar de una vez lo que haya acumulado sin conexión.
- Cada medición lleva un `clientId` (UUID generado en la base) y su `createdAt`. Si llega otra vez el mismo `clientId`, no se duplica: ya funciona así en la API (`HealthService.createMetric`).
- Se valida igual que una medición hecha a mano (rangos, campos y medidas activadas en el perfil).
- **Fechas:** se rechazan las del futuro (con un margen de 5 minutos) y las de antes de dar de alta la base. Así no entran lecturas con la hora mal (ver «La hora», en el punto 7).
- **La respuesta separa cada medición** según lo que tiene que hacer la base con ella:
  - `accepted`: guardada o ya existente. La base la borra de su cola.
  - `rejected`: no se guardará nunca (medida desactivada en el perfil, valor fuera de rango, fecha imposible). La base también la borra y lo anota en su registro, para no reintentarla sin fin.
  - Si falla la petición entera (sin conexión, error del servidor), la base lo reintenta todo más tarde.
- **Un lote se procesa de una vez**: se guardan todas las mediciones y después se calculan los avisos **una sola vez**. Hoy cada medición carga el historial entero del perfil para decidir el aviso. Con 100 a la vez serían 100 lecturas completas y la función de Vercel podría cortarse.
- El autor (`createdById`) queda vacío y la medición se marca con su base (ver el punto 4).

### `POST /devices/heartbeat`

Un aviso de «sigo viva» cada pocos minutos. Actualiza `lastSeenAt` aunque no haya mediciones.

## 4. Cambios en el esquema

- `HealthMetric` pasa a tener `source` (`manual` o `device`, por defecto `manual`) y `deviceId` opcional.
- Si se borra una base, sus mediciones se quedan (`deviceId` a null); siguen marcadas como automáticas.
- Hace falta una migración, que lanzarías tú con `npx prisma migrate deploy`. Solo añade, así que se puede aplicar antes de desplegar.

## 5. Qué se envía y con qué frecuencia

Los aparatos no miden igual, así que se tratan por separado.

**Banda de pecho (pulso continuo, una lectura por segundo)**
- No se envía cada lectura: serían 86.400 al día.
- Se envía **una medición cada 15 minutos** mientras la banda esté puesta: la **mediana** del último minuto, que resiste mejor los picos sueltos que la media.
- Se descartan las lecturas sin contacto con la piel. El propio estándar lo indica en los bits 1 y 2 del primer byte. Esto también descubre lecturas repetidas como la de 87 bpm.
- Sin contacto durante más de 5 minutos, se considera que no la lleva y no se envía nada.

**Tensiómetro de brazo (el aparato pensado para el día a día)**
- Cada medición se envía tal cual: tensión y pulso, con la hora a la que se tomó (la del propio tensiómetro).
- Muchos tensiómetros guardan las últimas mediciones en memoria. La base pide las que no tenga todavía, así que si la base estaba apagada, no se pierden.

**Báscula y pulsioxímetro** (si se añaden más adelante)
- Igual que el tensiómetro: una medición por uso.

## 6. Avisos en el móvil

Hoy, cada medición fuera de rango envía una notificación a quien tenga las alertas activadas en ese perfil (y el módulo «Alertas» en su cuenta). Con mediciones automáticas hay que evitar el exceso.

- **Sin cambios** para las mediciones hechas a mano.
- **Nada de avisos atrasados:** si la base envía lo acumulado tras estar sin internet, no se avisa de mediciones de hace **más de 2 horas**. De un lote, como mucho se avisa de la **más reciente** fuera de rango.
- **Tensiómetro** (una medición por uso): como una manual.
- **Banda (mediciones continuas)**:
  - Solo avisa si el valor fuera de rango **se repite en dos envíos seguidos**, es decir, unos 30 minutos.
  - Como mucho, **un aviso por medida cada 2 horas**.
  - Así, un pico al subir escaleras no despierta a nadie.
- **Base sin conexión** (más de 24 h): aviso en la web y, si se decide, notificación al móvil. Si es notificación, solo a quien tenga el módulo «Alertas».

## 7. El programa de la base

- **Python**, con `bleak` (Bluetooth) y `httpx` (envío). Vive en `~/vitalai` dentro de la Raspberry; el código fuente, en el repo en `base-app/`.
- **Configuración** en `/etc/vitalai/base.toml`: URL de la API, token (con permisos `600`, legible solo por el servicio) y aparatos asociados.
  - La URL es la de la **API**, no la de la web (`vitalai.cat`). El cambio de dominio no le afecta.
- **Cola local** en SQLite: cada medición se guarda primero en la tarjeta y después se envía. Sin internet se acumula, y al volver se vacía por lotes. Borra lo `accepted` y lo `rejected`, y reintenta el resto.
- **La hora:** la Raspberry no tiene reloj propio. Si se reinicia sin internet, la hora es incorrecta hasta que se sincroniza.
  - La banda no guarda lecturas hasta que la hora esté sincronizada (`timedatectl`: `NTPSynchronized=yes`).
  - El tensiómetro no tiene este problema: cada medición trae su propia hora.
  - La API rechaza igualmente las fechas imposibles (punto 3).
- **Servicio de systemd** con `Restart=always`: arranca solo al encender y se reinicia si falla.
- **Registros** en el journal (`journalctl -u vitalai-base`), visibles por Pi Connect.
- **Actualizaciones**: un `git pull` y reiniciar el servicio, hecho por Pi Connect, sin ir a la casa.
- **Bluetooth**: comprobar al arrancar que no esté bloqueado (lo que pasó en la prueba).

## 8. En la web

- **Perfiles → botón «Bases»** en cada perfil, como los de medidas y personas con acceso. Usa la ventana de lista de MODALES.md.
  - Cada base con su nombre y «Última conexión: hace 4 min».
  - Añadir (muestra el token una sola vez), renombrar y revocar. Revocar pide confirmación (`ConfirmDialog`, destructiva).
  - Solo el propietario y los editores ven los botones de añadir, renombrar y revocar.
- **Marca «Automática»** (un icono pequeño) en tarjetas, tabla, gráficas e informe, para distinguirlas de las metidas a mano.
- **Autor:** donde hoy sale quién la añadió, en las de la base sale su nombre: «Base · Casa de la abuela».
- **Base sin conexión** más de 24 h: aviso en el perfil, por ejemplo «La base de casa no envía datos desde ayer». Sirve para detectar que se ha desenchufado o que se ha caído el wifi.
- Las mediciones automáticas se pueden **editar o borrar** como cualquier otra, por ejemplo una lectura errónea.
- Filtro opcional en Registros: «Solo manuales» o «Solo automáticas».
- Textos en `es.json` y `ca.json`.

## 9. Seguridad y privacidad

- La base solo tiene un token de escritura para un perfil. Si alguien entra en ella, no puede leer el historial ni escribir en otros perfiles.
- La comunicación con la API va por HTTPS, como la web.
- Los datos no pasan por ninguna nube de terceros: van del aparato a la base y de la base a nuestra API. Pi Connect solo se usa para el mantenimiento.
- Hay que actualizar PRIVACIDAD.md: qué datos envía la base, a qué perfil, dónde se guardan, quién puede gestionarla y cómo revocarla.
- La base aplica las actualizaciones de seguridad del sistema sola (`unattended-upgrades`).

## 10. Volumen de datos

Con la banda puesta 12 h al día salen unas 50 mediciones diarias, unas **18.000 al año** por perfil. Además de las manuales.

- **Abrir la app:** hoy descarga **todo** el historial del perfil cada vez. Con este volumen, la apertura se volvería lenta (justo lo que acabamos de acelerar).
  - Lo pendiente de MEJORAS-9, **abrir solo con los últimos meses** y pedir lo antiguo bajo demanda, deja de ser opcional.
  - Afecta a «Todo», a los filtros y a la regla del peso (que mira los máximos de los últimos días). Tiene su propia fase.
- **Avisos:** hoy calculan los estados con todo el historial en cada medición nueva. Hay que limitarlos a los registros recientes (los umbrales solo miran la medición; la regla del peso, sus últimos días; la del CA125, la anterior).
- Las gráficas ya están preparadas para muchos puntos (MEJORAS-9: líneas de tendencia y puntos agrupados).

## 11. Fases

1. **API**: tabla `Device` ligada al perfil, permisos, token, `POST /devices/metrics` por lotes (respuesta por medición, validación de fechas, avisos calculados una vez), heartbeat, límite de peticiones y campo `source`, con sus tests. Migración.
2. **Avisos**: no avisar de mediciones atrasadas, solo de la más reciente del lote, y calcular solo con los registros recientes.
3. **Base con la banda Coospo**: cola, espera de la hora, envío y servicio de systemd. Prueba de extremo a extremo en tu casa, con un perfil de prueba.
4. **Web**: Perfiles → Bases, marca «Automática», autor de la base y aviso de base sin conexión.
5. **Abrir con los últimos meses** (pendiente de MEJORAS-9). Puede ir antes de la fase 1 si se decide así (ver decisiones).
6. **Avisos de la banda**: regla de dos seguidas y pausa de 2 horas.
7. **Tensiómetro**: elegir el modelo, comprobar que se lee y añadirlo a la base.
8. **Instalación en casa de la abuela**: crear o elegir su perfil, cambiar el wifi, probar el alcance del Bluetooth y dejarla enchufada.

## 12. Decisiones pendientes

1. ~~**¿De quién son los datos?**~~ **Resuelta:** con los perfiles, la base envía al perfil de la persona que se mide.
2. **Aparato del día a día.** La banda de pecho sirve para probar, pero llevarla todo el día es incómodo para una persona mayor. Lo práctico parece un **tensiómetro de brazo con Bluetooth estándar** (tensión y pulso). ¿Lo buscamos?
3. **Frecuencia de la banda**: ¿15 minutos te parece bien, o prefieres más o menos?
4. **Avisos de las mediciones automáticas**: ¿te parece bien la regla de dos seguidas y un máximo cada 2 horas? ¿Y no avisar de lo que tenga más de 2 horas?
5. **Aviso de base sin conexión**: ¿solo en la web, o también como notificación al móvil?
6. **Abrir con los últimos meses**: ¿antes de empezar (más seguro) o después de probar la banda (se ve antes la base funcionando)?
