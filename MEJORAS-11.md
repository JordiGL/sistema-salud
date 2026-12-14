# Mejoras — undécima revisión: vigilar el pulso todo el día y medir sin móvil, con una base en casa

Objetivo: que las mediciones lleguen solas a Vitalai, sin usar el móvil, y que se pueda **llevar la banda todo el día en casa** y recibir un aviso en el móvil si el pulso se sale del umbral de forma sostenida.

Dos usos, por este orden:
1. **Tú, en casa, con la banda de pecho:** vigilancia continua del pulso, con avisos.
2. **La abuela, con un tensiómetro:** mediciones puntuales que llegan solas, sin que tenga que tocar el móvil.

La pieza central es una **base**: una Raspberry Pi Zero 2 W enchufada en casa y conectada al wifi. Lee los aparatos por Bluetooth y envía las mediciones a la API, al perfil de esa persona. Los avisos salen de la API, como los de ahora.

```
Aparato (Bluetooth) ──► Base (Raspberry Pi) ──► wifi ──► API Vitalai ──► perfil ──► web
                                                              └──► aviso al móvil
```

**Estado de la prueba (10 dic 2026):**
- Raspberry Pi OS Lite de 64 bits instalado, con el nombre `vitalai-base` y Pi Connect activado.
- El Bluetooth funciona. Hubo que desbloquearlo con `rfkill`.
- La base ya lee el sensor de pulso **Coospo H6M** (banda de pecho) con el perfil Bluetooth estándar de frecuencia cardiaca.
- Pendiente de revisar: durante 30 s marcó siempre 87 bpm. Puede ser falta de contacto con la piel (ver el punto 5).

**Revisado el 14 dic 2026:**
- El plan se escribió antes de que existieran los perfiles, los permisos y los módulos. Esta versión lo adapta: la base envía a un perfil, se gestiona desde Perfiles y se resuelven los problemas de volumen y de hora que no estaban previstos.
- **MEJORAS-21 ya está en producción.** La medición tiene `source` y `sourceName`, la web lee la banda descartando las lecturas sin contacto, y las mediciones tomadas con un aparato llevan su marca junto al valor. La base lo aprovecha.
- **Nuevo objetivo:** llevar la banda todo el día y avisar si el pulso se sale del umbral. Cambian el envío (punto 5) y los avisos (puntos 6 y 7).
- **Ajustes propios** (decidido el 14 dic): el módulo «Base en casa» (ya existía, se activa por cuenta) tiene sus opciones por perfil: cada cuánto se guarda en el historial, cuántos minutos fuera de rango antes de avisar, tiempo mínimo entre avisos y si avisar al móvil cuando la base se desconecta.
- **Más adelante, una app de Android** podría hacer lo mismo fuera de casa. Las reglas de vigilancia (punto 6) se escriben para que sirvan a las dos, y los avisos se deciden en la API para que no se dupliquen.

---

## 1. La base y su perfil

Cada base envía las mediciones de **una persona**, es decir, de **un perfil**. Para la abuela se crea su perfil (o se usa el que ya tenga) y la base se da de alta en él. Una base puede leer varios aparatos de esa persona (banda, tensiómetro).

- Nueva tabla `Device`: `id`, `profileId`, `name` («Casa»), `tokenHash`, `createdById`, `createdAt`, `lastSeenAt`, `lastReadingAt`, `battery` (de la banda, si la informa), `revokedAt`.
  - Al borrar el perfil, se borran sus bases (como el resto de sus datos).
- **Quién la gestiona:** el propietario y los editores del perfil. Los lectores la ven, pero no pueden añadirla ni revocarla.
  - Nuevo sujeto `Device` en `abilities.ts`, con su fila en `abilities.spec.ts`.
  - Las rutas nuevas, en `permissions.http.spec.ts`.
  - `npm run sync:permissions` en la web y actualizar la tabla de PRIVACIDAD.md (ver README, «Permisos»).

## 2. Cómo se identifica la base ante la API

No usará el usuario y la contraseña de la web. Tendrá su **propio token de dispositivo**.

- Se crea al dar de alta la base. Se muestra **una sola vez** para copiarlo en la base. En la base de datos solo se guarda su hash (SHA-256): el token es largo y aleatorio, así que no necesita un cifrado lento como una contraseña.
- El token **solo sirve para enviar mediciones a su perfil y leer sus umbrales y medidas activas** (para saber cuándo avisar). No permite leer el historial, borrar nada, cambiar ajustes ni escribir en otro perfil. Si se pierde o roban la Raspberry, basta con revocarlo y crear otro.
- Un guard propio (`DeviceAuthGuard`) solo para los endpoints de dispositivo.
- **Límite de peticiones:** con el mismo sistema que el login (`LoginRateLimiter`, guardado en la base de datos). **No** con `@nestjs/throttler`: falla en Vercel (ver README, «Dependencias de la API en Vercel»).

## 3. Endpoints de la base

### `POST /devices/metrics`

Con el token en `Authorization: Bearer …`. El perfil es el de la base: la petición no lo indica.

- Acepta **varias mediciones a la vez** (hasta 100). Así la base puede vaciar de una vez lo que haya acumulado sin conexión.
- Cada medición lleva un `clientId` (UUID generado en la base), su `createdAt` y `sourceName` (el aparato: «Coospo H6M»). Si llega otra vez el mismo `clientId`, no se duplica: ya funciona así en la API (`HealthService.createMetric`).
- Las de la banda llevan además `continuous: true` y, cuando toca avisar, `alert: true` cuando la base ha visto el pulso fuera de rango de forma sostenida (punto 6). Es lo único que puede disparar un aviso de la banda.
- Se valida igual que una medición hecha a mano (rangos, campos y medidas activadas en el perfil).
- **Fechas:** se rechazan las del futuro (con un margen de 5 minutos) y las de antes de dar de alta la base. Así no entran lecturas con la hora mal (ver «La hora», en el punto 8).
- **La respuesta separa cada medición** según lo que tiene que hacer la base con ella:
  - `accepted`: guardada o ya existente. La base la borra de su cola.
  - `rejected`: no se guardará nunca (medida desactivada en el perfil, valor fuera de rango, fecha imposible). La base también la borra y lo anota en su registro, para no reintentarla sin fin.
  - Si falla la petición entera (sin conexión, error del servidor), la base lo reintenta todo más tarde.
- **Un lote se procesa de una vez**: se guardan todas las mediciones y después se calculan los avisos **una sola vez**. Hoy cada medición carga el historial entero del perfil para decidir el aviso. Con 100 a la vez serían 100 lecturas completas y la función de Vercel podría cortarse.
- El autor (`createdById`) queda vacío, `source` es `device` y la medición queda ligada a su base (punto 4).

### `GET /devices/config`

Los umbrales y las medidas activas del perfil. La base lo pide al arrancar y cada hora, y lo guarda para seguir vigilando sin internet.

### `POST /devices/heartbeat`

Un aviso de «sigo viva» cada pocos minutos, aunque no haya mediciones. Actualiza `lastSeenAt` y, si los envía, `lastReadingAt` (última lectura válida de la banda) y `battery`.

## 4. Cambios en el esquema

- `source` (`manual`, `bluetooth` o `device`) y `sourceName` **ya existen** (MEJORAS-21). `device` estaba reservado para la base.
- Falta `deviceId` opcional en `HealthMetric`. Si se borra una base, sus mediciones se quedan (`deviceId` a null) y siguen marcadas como de la base.
- El origen se guarda por medición. Para la base basta: cada medición viene de un solo aparato (la banda manda pulso; el tensiómetro, tensión y pulso juntos).
- Hace falta una migración, que lanzarías tú con `npx prisma migrate deploy`. Solo añade, así que se puede aplicar antes de desplegar.

## 5. Qué se envía y con qué frecuencia

Los aparatos no miden igual, así que se tratan por separado.

**Banda de pecho (pulso continuo, una lectura por segundo)**
- Se descartan las lecturas sin contacto con la piel o imposibles, con el mismo criterio que la web (`lib/bluetooth/heart-rate.ts`). Esto también descubre lecturas repetidas como la de 87 bpm.
- Cada minuto, la base calcula la **mediana** de ese minuto (resiste los picos sueltos mejor que la media). No se envía: sirve para vigilar.
- **Cada 15 minutos** envía una medición para el historial: la mediana del cuarto de hora.
- **Si el pulso sigue fuera de rango** (punto 6), envía una medición al momento, con `alert: true`, sin esperar al cuarto de hora.
- Sin contacto durante más de 5 minutos, se considera que no la lleva y no se envía nada.
- Fuera del alcance de la base no hay lecturas. Al volver, se reconecta sola.

**Tensiómetro de brazo (el aparato pensado para la abuela)**
- Cada medición se envía tal cual: tensión y pulso, con la hora a la que se tomó (la del propio tensiómetro).
- Muchos tensiómetros guardan las últimas mediciones en memoria. La base pide las que no tenga todavía, así que si la base estaba apagada, no se pierden.
- Será el mismo modelo que se elija en MEJORAS-21, fase 4.

**Báscula y pulsioxímetro** (si se añaden más adelante)
- Igual que el tensiómetro: una medición por uso.

## 6. Reglas de vigilancia del pulso

Comunes a la base y a una futura app de Android.

- **Fuera de rango sostenido:** 5 medianas de minuto seguidas fuera de los umbrales del perfil. Un pico al subir escaleras no avisa; 5 minutos seguidos, sí.
- Entonces se envía la mediana de esos 5 minutos con `alert: true`, y otra vez al momento si pasa de aviso a alerta. Mientras siga fuera, las del historial llevan también `alert`: la API decide la pausa.
- **La API decide si avisa**, con el mismo cálculo de estados que para una medición a mano. Así, la base solo usa los umbrales para saber cuándo enviar.
- **Pausa entre avisos:** como mucho un aviso por medida y perfil **cada 2 horas** (salvo que empeore de aviso a alerta), venga de donde venga. Si un día la base y el móvil leen a la vez, no se avisa dos veces.
- **Nada de avisos atrasados:** no se avisa de mediciones de hace **más de 2 horas** (la base estuvo sin internet). De un lote, como mucho de la **más reciente**.
- **Ejemplos de prueba compartidos:** secuencias de lecturas con su resultado esperado (cuándo enviar y cuándo con `alert`), en `base-app/tests/data/`. Los usarán los tests de la base y los de una futura app, para que las dos vigilen igual.

## 7. Avisos en el móvil

Los reciben, como ahora, quienes tengan las alertas activadas en ese perfil (y el módulo «Alertas» en su cuenta).

- **Mediciones hechas a mano y desde la app (MEJORAS-21):** sin cambios.
- **Tensiómetro de la base** (una medición por uso): como una manual, con la regla de no avisar de lo atrasado.
- **Banda de la base:** solo las mediciones con `alert`, con la pausa de 2 horas (punto 6).
- **Batería baja de la banda** (si la banda la informa, con el servicio estándar de batería): aviso en la web y una notificación al bajar del 15 %.
- **Base sin conexión** (más de 24 h): aviso en la web y, si se decide, notificación al móvil.
- **Banda sin señal:** ver las decisiones. Quitársela es normal, así que no avisa salvo que se decida lo contrario.

## 8. El programa de la base

- **Python**, con `bleak` (Bluetooth) y `httpx` (envío). Vive en `~/vitalai` dentro de la Raspberry; el código fuente, en el repo en `base-app/`.
- **Configuración** en `/etc/vitalai/base.toml`: URL de la API, token (con permisos `600`, legible solo por el servicio) y aparatos asociados.
  - La URL es la de la **API**, no la de la web (`vitalai.cat`).
- **Lectura de los formatos**: igual que `web-app/src/lib/bluetooth/`, con los mismos datos de ejemplo en los tests.
- **Cola local** en SQLite: cada medición se guarda primero en la tarjeta y después se envía. Sin internet se acumula, y al volver se vacía por lotes. Borra lo `accepted` y lo `rejected`, y reintenta el resto.
- **Umbrales en local**: los de `GET /devices/config`, para seguir vigilando sin internet. Lo que se detecte sin conexión se envía al volver, pero la API no avisa si tiene más de 2 horas.
- **La hora:** la Raspberry no tiene reloj propio. Si se reinicia sin internet, la hora es incorrecta hasta que se sincroniza.
  - La banda no guarda lecturas hasta que la hora esté sincronizada (`timedatectl`: `NTPSynchronized=yes`).
  - El tensiómetro no tiene este problema: cada medición trae su propia hora.
  - La API rechaza igualmente las fechas imposibles (punto 3).
- **Servicio de systemd** con `Restart=always`: arranca solo al encender y se reinicia si falla.
- **Registros** en el journal (`journalctl -u vitalai-base`), visibles por Pi Connect.
- **Actualizaciones**: un `git pull` y reiniciar el servicio, hecho por Pi Connect, sin ir a la casa.
- **Bluetooth**: comprobar al arrancar que no esté bloqueado (lo que pasó en la prueba).

## 9. En la web

Todo, solo con el módulo «Base en casa» activado. La base sigue enviando aunque se desactive; para cortarla, se revoca.

- **Ajustes → Base en casa** (del perfil abierto):
  - **Opciones de vigilancia:** historial cada 15 min (de 5 a 60), avisar tras 5 min fuera de rango (de 1 a 30), mínimo 120 min entre avisos (de 30 a 720) y avisar si la base se desconecta (desactivado).
  - **Pausar avisos** 1 hora, para hacer ejercicio.
- **Perfiles → botón «Bases»** en cada perfil, como los de medidas y personas con acceso. Usa la ventana de lista de MODALES.md.
  - Cada base con su nombre, «Última conexión: hace 4 min», la última lectura de la banda y su batería.
  - Añadir (muestra el token una sola vez), renombrar y revocar. Revocar pide confirmación (`ConfirmDialog`, destructiva).
  - Solo el propietario y los editores ven los botones de añadir, renombrar y revocar.
- **Marca de origen:** ya existe (`SourceMark`, junto al valor). Para la base, otro icono, y en su ventana «Base · Casa · Coospo H6M».
- **Autor:** donde hoy sale quién la añadió, en las de la base sale su nombre.
- **Base sin conexión** más de 24 h: aviso en el perfil, por ejemplo «La base de casa no envía datos desde ayer». Sirve para detectar que se ha desenchufado o que se ha caído el wifi.
- Las mediciones de la base se pueden **editar o borrar** como cualquier otra, por ejemplo una lectura errónea.
- Filtro opcional en Registros: «Solo manuales» o «Solo con aparato».
- **Gráficas:** con decenas de mediciones al día, valorar distinguirlas o mostrar la tendencia del día.
- Textos en `es.json` y `ca.json`.

## 10. Alcance y comodidad

- El Bluetooth llega a unos 10 m en interior, menos con paredes; la Raspberry Pi Zero tiene una antena pequeña. Hay que probar en casa dónde ponerla para cubrir las habitaciones donde estás. Fuera de alcance no hay vigilancia.
- Llevar la banda muchas horas: contactos humedecidos, piel limpia y lavar la banda. La pila de botón durará bastante menos que con un uso deportivo: por eso el aviso de batería.

## 11. Seguridad y privacidad

- La base solo tiene un token para enviar mediciones a un perfil y leer sus umbrales. Si alguien entra en ella, no puede leer el historial ni escribir en otros perfiles.
- La comunicación con la API va por HTTPS, como la web.
- Los datos no pasan por ninguna nube de terceros: van del aparato a la base y de la base a nuestra API. Pi Connect solo se usa para el mantenimiento.
- Hay que actualizar PRIVACIDAD.md: qué datos envía la base, a qué perfil, dónde se guardan, quién puede gestionarla y cómo revocarla.
- La base aplica las actualizaciones de seguridad del sistema sola (`unattended-upgrades`).

## 12. Volumen de datos

Con la banda puesta 16 h al día salen unas 64 mediciones diarias, unas **23.000 al año** por perfil. Además de las manuales.

- **Abrir la app:** hoy descarga **todo** el historial del perfil cada vez. Con este volumen, la apertura se volvería lenta.
  - Lo pendiente de MEJORAS-9, **abrir solo con los últimos meses** y pedir lo antiguo bajo demanda, deja de ser opcional.
  - Afecta a «Todo», a los filtros y a la regla del peso (que mira los máximos de los últimos días). Tiene su propia fase.
- **Avisos:** hoy calculan los estados con todo el historial en cada medición nueva. Hay que limitarlos a los registros recientes (los umbrales solo miran la medición; la regla del peso, sus últimos días; la del CA125, la anterior).
- Las gráficas ya están preparadas para muchos puntos (MEJORAS-9: líneas de tendencia y puntos agrupados).

## 13. Fases

1. ✅ **API** (hecha; falta lanzar la migración y desplegar): tabla `Device` ligada al perfil, permisos, token, `POST /devices/metrics` por lotes (respuesta por medición, `alert`, validación de fechas), `GET /devices/config`, heartbeat, límite de peticiones, `deviceId`, y las rutas de la web para gestionar bases, opciones y pausa, con sus tests. Migración `20261215100000_devices`. **Las mediciones de una base todavía no avisan**: llega en la fase 2.
2. ✅ **Avisos** (hechos; sin desplegar): solo las de la banda con `alert`, pausa entre avisos y pausa de ejercicio, nada atrasado, solo la más reciente del lote y batería baja. El historial solo se carga si la medición lleva peso o CA125. Queda para la fase 4 el aviso de base sin conexión.
3. ✅ **Base con la banda** (en `base-app/`; probada el 15 dic con una Wahoo TICKR FIT): lectura continua, medianas, historial, vigilancia sostenida, cola, espera de la hora, umbrales en local y servicio de systemd. El token se crea con `npm run device` hasta que exista la pantalla. Prueba en casa con el perfil «Prueba banda».
4. ✅ **Web**: Ajustes → Base en casa (bases con su última conexión y batería, opciones y pausa), aviso en Registros y notificación opcional si una base lleva más de un día sin conectarse. No se añadió el botón en Perfiles (repetía lo mismo), ni el nombre de la base en la marca de cada medición, ni el filtro «solo con aparato».
5. ✅ **Abrir con los últimos meses** (pendiente de MEJORAS-9): al abrir, de las mediciones de pulso de una base solo se cargan las de los últimos 90 días; las anteriores se piden con «Cargar todo», y también antes de descargar CSV, XML o JSON. El informe carga siempre todo. Lo apuntado a mano y los eventos se siguen cargando enteros: ocupan poco y así «Todo», los filtros y las reglas del peso y del CA125 no cambian.
6. **Tensiómetro**: el modelo de MEJORAS-21, fase 4, añadido a la base.
7. **Instalación en casa de la abuela**: crear o elegir su perfil, cambiar el wifi, probar el alcance del Bluetooth y dejarla enchufada.

## 14. Decisiones

1. **¿De quién son los datos?** La base envía al perfil de la persona que se mide.
2. **Por dónde empezar.** Primero tú con la banda (vigilancia todo el día), después la abuela con el tensiómetro.
3. **Frecuencia del historial:** una medición cada 15 minutos (se puede cambiar en las opciones).
4. **Cuándo avisar:** 5 minutos seguidos fuera de rango, un aviso como mucho cada 2 horas (se pueden cambiar) y nada de lo que tenga más de 2 horas.
5. **Ejercicio:** un botón para pausar los avisos 1 hora.
6. **Banda sin señal:** no avisa; quitársela es normal.
7. **Base sin conexión:** aviso en la web, y notificación al móvil como opción, desactivada de entrada.
8. **Abrir con los últimos meses:** solo se recortan las mediciones de la base, que son las únicas que crecen sin parar.
