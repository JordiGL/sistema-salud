# Mejoras — undécima revisión: mediciones automáticas desde una base en casa

Objetivo: que las mediciones lleguen solas a Vital.ai, sin que la persona que se mide tenga que usar un móvil ni una app.

La pieza central es una **base**: una Raspberry Pi Zero 2 W enchufada en casa, conectada al wifi. Lee los aparatos por Bluetooth y envía las mediciones a la API.

```
Aparato (Bluetooth) ──► Base (Raspberry Pi) ──► wifi ──► API Vital.ai ──► web
```

**Estado de la prueba (10 dic 2026):**
- Raspberry Pi OS Lite de 64 bits instalado, con el nombre `vitalai-base` y Pi Connect activado.
- El Bluetooth funciona. Hubo que desbloquearlo con `rfkill`.
- La base ya lee el sensor de pulso **Coospo H6M** (banda de pecho) con el perfil Bluetooth estándar de frecuencia cardiaca.
- Pendiente de revisar: durante 30 s marcó siempre 87 bpm. Puede ser falta de contacto con la piel (ver el punto 3).

---

## 1. Cómo se identifica la base ante la API

No usará el usuario y la contraseña de la web. Tendrá su **propio token de dispositivo**.

- Nueva tabla `Device`: `id`, `name` («Casa de la abuela»), `tokenHash`, `createdAt`, `lastSeenAt`, `revokedAt`.
- Se da de alta desde **Ajustes → Bases**, con el botón «Añadir base». El token se muestra **una sola vez** para copiarlo en la base. En la base de datos solo se guarda su hash (SHA-256), igual que una contraseña.
- El token **solo sirve para enviar mediciones**. No permite leer el historial, borrar nada ni cambiar los ajustes. Si se pierde o roban la Raspberry, basta con revocarlo en Ajustes y crear otro.
- Un guard propio (`DeviceAuthGuard`) solo para los endpoints de dispositivo, con límite de peticiones por minuto.

## 2. Endpoint para enviar mediciones

`POST /devices/metrics`, con el token en `Authorization: Bearer …`.

- Acepta **varias mediciones a la vez** (hasta 100). Así la base puede vaciar de una vez lo que haya acumulado sin conexión.
- Cada medición lleva un `clientId` (UUID generado en la base) y su `createdAt`. El reenvío ya está resuelto en la API actual: si llega otra vez el mismo `clientId`, no se duplica.
- Se valida igual que una medición hecha a mano (rangos, campos).
- Responde con los `clientId` aceptados. La base solo borra de su cola los aceptados.
- `POST /devices/heartbeat`: un aviso de «sigo viva» cada pocos minutos. Actualiza `lastSeenAt` aunque no haya mediciones.

Cambio en el esquema: `HealthMetric` pasa a tener `source` (`manual` o `device`, por defecto `manual`) y `deviceId` opcional. Hace falta una migración, que lanzarías tú con `npx prisma migrate deploy`.

## 3. Qué se envía y con qué frecuencia

Los aparatos no miden igual, así que se tratan por separado.

**Banda de pecho (pulso continuo, una lectura por segundo)**
- No se envía cada lectura: serían 86.400 al día.
- Se envía **una medición cada 15 minutos** mientras la banda esté puesta: la **mediana** del último minuto, que resiste mejor los picos sueltos que la media.
- Se descartan las lecturas sin contacto con la piel. El propio estándar lo indica en los bits 1 y 2 del primer byte. Esto también descubre lecturas repetidas como la de 87 bpm.
- Sin contacto durante más de 5 minutos, se considera que no la lleva y no se envía nada.

**Tensiómetro de brazo (el aparato pensado para el día a día)**
- Cada medición se envía tal cual: tensión y pulso, con la hora a la que se tomó.
- Muchos tensiómetros guardan las últimas mediciones en memoria. La base pide las que no tenga todavía, así que si la base estaba apagada, no se pierden.

**Báscula y pulsioxímetro** (si se añaden más adelante)
- Igual que el tensiómetro: una medición por uso.

## 4. Avisos en el móvil

Hoy, cada medición fuera de rango envía una notificación. Con mediciones automáticas, eso podría ser un aviso cada 15 minutos.

- **Sin cambios** para las mediciones hechas a mano y para las del tensiómetro (una por uso).
- **Mediciones continuas (banda)**:
  - Solo avisa si el valor fuera de rango **se repite en dos envíos seguidos**, es decir, unos 30 minutos.
  - Como mucho, **un aviso por medida cada 2 horas**.
  - Así, un pico al subir escaleras no despierta a nadie.

## 5. En la web

- **Marca «Automática»** (un icono pequeño) en tarjetas, tabla, gráficas e informe, para distinguirlas de las metidas a mano.
- **Ajustes → Bases**:
  - Cada base con su nombre, «Última conexión: hace 4 min» y los botones para revocarla o renombrarla.
  - Si una base lleva **más de 24 h sin conectar**, aviso en la web y, opcionalmente, una notificación: «La base de casa no envía datos desde ayer». Sirve para detectar que se ha desenchufado o que se ha caído el wifi.
- Las mediciones automáticas se pueden **editar o borrar** como cualquier otra, por ejemplo una lectura errónea.
- Filtro opcional en Registros: «Solo manuales» o «Solo automáticas».

## 6. El programa de la base

- **Python**, con `bleak` (Bluetooth) y `httpx` (envío). Vive en `~/vitalai` dentro de la Raspberry; el código fuente, en el repo en `base-app/`.
- **Configuración** en `/etc/vitalai/base.toml`: URL de la API, token (con permisos `600`, legible solo por el servicio) y aparatos asociados.
- **Cola local** en SQLite: cada medición se guarda primero en la tarjeta y después se envía. Sin internet se acumula, y al volver se vacía por lotes.
- **Servicio de systemd** con `Restart=always`: arranca solo al encender y se reinicia si falla.
- **Registros** en el journal (`journalctl -u vitalai-base`), visibles por Pi Connect.
- **Actualizaciones**: un `git pull` y reiniciar el servicio, hecho por Pi Connect, sin ir a la casa.
- **Bluetooth**: comprobar al arrancar que no esté bloqueado (lo que pasó en la prueba).

## 7. Seguridad y privacidad

- La base solo tiene un token de escritura. Si alguien entra en ella, no puede leer el historial.
- La comunicación con la API va por HTTPS, como la web.
- Los datos no pasan por ninguna nube de terceros: van del aparato a la base y de la base a nuestra API. Pi Connect solo se usa para el mantenimiento.
- Hay que actualizar PRIVACIDAD.md: qué datos envía la base, dónde se guardan y cómo revocarla.
- La base aplica las actualizaciones de seguridad del sistema sola (`unattended-upgrades`).

## 8. Volumen de datos

Con la banda puesta 12 h al día salen unas 50 mediciones diarias, unas **18.000 al año**. Además de las manuales.

- La web y las gráficas ya están preparadas para muchos puntos (MEJORAS-9: líneas de tendencia y puntos agrupados).
- Con este volumen, conviene retomar lo que quedó pendiente en MEJORAS-9: **abrir solo con los últimos meses** y pedir el resto bajo demanda.
- Las notificaciones calculan los estados con todo el historial en cada medición nueva. Con este volumen habrá que limitarlas a los registros recientes.

## 9. Fases

1. **API**: tabla `Device`, token, `POST /devices/metrics`, heartbeat y campo `source`, con sus tests. Migración.
2. **Base con la banda Coospo**: cola, envío, servicio de systemd. Prueba de extremo a extremo en tu casa.
3. **Web**: marca «Automática», Ajustes → Bases y aviso de base sin conexión.
4. **Avisos**: regla de repetición y pausa para las mediciones continuas.
5. **Tensiómetro**: elegir el modelo, comprobar que se lee y añadirlo a la base.
6. **Instalación en casa de la abuela**: cambiar el wifi, probar el alcance del Bluetooth y dejarla enchufada.

## 10. Decisiones pendientes

1. **¿De quién son los datos?** Hoy Vital.ai guarda **un único historial**, sin separar personas.
   - Si la abuela es la persona cuyos datos ya ves en la app, todo encaja tal cual.
   - Si es otra persona, antes habría que separar historiales por persona. Sería un cambio grande en la API y en la web, que iría en un plan aparte.
2. **Aparato del día a día.** La banda de pecho sirve para probar, pero llevarla todo el día es incómodo para una persona mayor. Lo práctico parece un **tensiómetro de brazo con Bluetooth estándar** (tensión y pulso). ¿Lo buscamos?
3. **Frecuencia de la banda**: ¿15 minutos te parece bien, o prefieres más o menos?
4. **Avisos de las mediciones automáticas**: ¿te parece bien la regla de dos seguidas y un máximo cada 2 horas?
5. **Aviso de base sin conexión**: ¿solo en la web, o también como notificación al móvil?
