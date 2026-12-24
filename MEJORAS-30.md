# Mejoras — trigésima revisión: la base, desde la web

Objetivo: no tener que entrar en la Raspberry para **darla de alta**, **actualizarla** o **reiniciarla**. Que todo se haga desde Ajustes → Bases.

**Estado:** fases 1 (22 dic 2026) y 2 (23 dic 2026) hechas y probadas en la Raspberry; fase 3 (24 dic 2026) hecha, con tres cosas descartadas a propósito: ver el final.

**Punto de partida (22 dic 2026):**
- **Alta.** Se clona el repositorio, se ejecuta `instalar.sh` dos veces y se escriben a mano en `/etc/vitalai/base.toml` la URL de la API y el token. El token se crea con `npm run device -- add`, desde un ordenador con acceso a la base de datos.
- **Actualizar.** Se entra por SSH o por Raspberry Pi Connect y se ejecuta `git pull && sh instalar.sh`.
- **Token que deja de valer** (base revocada, perfil borrado). La base se queda dando `401` hasta que alguien le pone otro a mano. Pasó el 22 dic 2026 al borrar el perfil que tenía la base.
- **La base ya recibe órdenes de la web.** Pide la configuración al arrancar y manda un aviso de «sigo viva» cada 2 minutos desde la fase 1 (eran 5; cada minuto si busca aparatos). Con la respuesta le llega la petición de abrir la red «Vitalai base» (MEJORAS-22). Las órdenes nuevas irán por el mismo camino.
- **El servicio está cerrado a propósito** (`vitalai-base.service`). Con `ProtectSystem=strict`, `ProtectHome=read-only` y `NoNewPrivileges`, el programa no puede cambiar su propio código, ni escribir en `/etc`, ni usar `sudo`. Solo escribe en `/var/lib/vitalai`. **Esto se mantiene.**

---

## 1. Revisión: qué cambia respecto a lo hablado

| Lo propuesto en el chat | Lo que se hará | Por qué |
|---|---|---|
| La base hace `git pull` cuando se lo piden | La base solo **deja un aviso** en su carpeta. Lo hace otra pieza de systemd, pequeña y aparte | El servicio no puede escribir en su código ni usar `sudo`, y no conviene darle permiso |
| La base muestra un código y se escribe en la web | **La web da el código** y se le pasa a la base | La base no tiene pantalla. Así la API no necesita una ruta abierta que cree nada, solo una que canjea códigos |
| El token, en `/etc/vitalai/base.toml` | En **`/var/lib/vitalai/token`**, y **manda sobre el de `base.toml`** | Es la única carpeta en la que la base puede escribir. Que mande el emparejado permite emparejar otra vez una base con el token viejo sin tocar `base.toml` |
| Imagen de tarjeta ya preparada | **Descartada** | Habría que rehacerla en cada versión, y el botón «Actualizar» ya la deja al día |
| Instalar sin teclear nada con un script de Imager | **Opcional, al final** (fase 3) | Depende de la versión de Imager y es frágil. Pegar una línea en Raspberry Pi Connect ya es poco |

**Reiniciar no necesita nada de eso.** El servicio tiene `Restart=always`: si la base se cierra sola, systemd la vuelve a arrancar a los 10 s.

**El código nuevo solo viene de GitHub**, nunca de la API. La API solo dice «actualízate». Si alguien entrase en la API, podría pedir una actualización, pero no colar un programa.

## 2. Emparejar: adiós a copiar el token

**En la web**, Ajustes → Bases → «Nueva base»:
1. Se escribe el nombre («Casa»).
2. Sale **la orden de instalación con el código dentro**, con un botón para copiarla y cuánto le queda de validez.
3. La ventana espera. Cuando la base se empareja, pasa sola a «Conectada».

Desaparece la ventana que enseña el token una vez: el token ya no lo ve nadie. `npm run device` se queda para emergencias.

**El código:**
- Tiene 8 caracteres (`K7MQ-3XPD`), sin los que se confunden (0/O, 1/I).
- Vale 15 minutos y una sola vez, y se guarda en la API con hash, como los tokens.
- Lo pueden pedir el propietario y los editores del perfil, los mismos que hoy añaden bases.

**En la API:**
- `POST /devices/pairings` (con sesión): crea el código para ese perfil y nombre.
- `POST /devices/pair` (sin sesión, con el código): crea la base y devuelve su token **una vez**. Tiene límite de intentos por IP, el mismo que el inicio de sesión. Un código caducado, usado o inventado responde lo mismo, sin pistas.
- Tabla nueva `device_pairings`: hash del código, perfil, nombre, quién lo pidió, caducidad y cuándo se usó. Lleva migración.

**En la base:**
- Si hay token en `/var/lib/vitalai/token` (emparejada desde la web), se usa ese.
- Si no, el de `base.toml` (las instaladas antes).
- Si no hay ninguno, la base está **sin emparejar**: no lee aparatos y lo dice en el registro.
- El código de la red «Vitalai base» sigue saliendo del token. Sin token, esa red no se abre hasta la fase 3.

**Volver a emparejar una base** (revocada o con el perfil borrado): «Nueva base» en la web y la misma orden. El instalador ve que ya está instalada y solo cambia el token.

## 3. Instalar con una línea

La orden que da la web:

```sh
curl -fsSL https://vitalai.cat/base/instalar.sh | sh -s -- K7MQ-3XPD
```

Se pega en la Raspberry, por SSH o por la consola de Raspberry Pi Connect. El script:
1. Instala lo que falte: `git`, `python3-venv` y `dnsmasq-base`.
2. Descarga **solo `base-app`** en `~/vitalai`, o la actualiza si ya está.
3. Escribe `/etc/vitalai/base.toml` con la URL de la API, sin token.
4. Ejecuta `instalar.sh` (servicio, permisos de wifi y la pieza que actualiza, del punto 4).
5. Canjea el código por el token y arranca la base.

Se puede repetir sin romper nada. Lo sirve vitalai.cat, nunca un sitio ajeno. Es corto y legible, y la URL de la API va en la orden, que la web da ya completa.

## 4. Actualizar y reiniciar desde la web

**Qué versión lleva.** En cada aviso de «sigo viva», la base dice:
- su versión (el último commit de `base-app`);
- si hay una nueva;
- cómo fue la última actualización.

Una vez al día, la pieza que actualiza hace `git fetch` y compara solo `base-app`. Lo de la web y la API no cuenta como versión nueva.

**En la web**, cada base tiene dos botones, cada uno con su ventana:
- **Actualizar** (flechas circulares): «Versión 3f2a1c0 · al día», o «Hay una versión nueva», con el botón «Actualizar» y el interruptor «Actualizar sola»;
- **Reiniciar** (icono de apagado), con su botón «Reiniciar»;
- el estado: «Pedido, puede tardar hasta 2 minutos», «Actualizando…», «Actualizada a 9b7e4d2», o el error.

**Cómo llega a la base.** Igual que la petición de wifi: la API guarda la petición con su fecha y la base la recibe en la respuesta del aviso. Cada petición se atiende una sola vez, aunque la base se reinicie.

**Reiniciar:** la base termina lo que estaba enviando, se cierra y systemd la vuelve a arrancar.

**Actualizar:**
1. La base deja el archivo `/var/lib/vitalai/actualizar`.
2. Una unidad `vitalai-update.path` lo ve y arranca `vitalai-update.service`. Es un único paso, como root, y vive aparte de la base.
3. Apunta la versión actual, hace `git pull --ff-only` (como el usuario `vital`), ejecuta `instalar.sh` y reinicia la base.
4. Si la base no arranca o no sigue en marcha unos 20 s, **vuelve a la versión anterior** y lo apunta como error.
5. Escribe el resultado, que la base manda en el siguiente aviso.

**Opcional: que se actualice sola.** Un interruptor por base, «Actualizar sola», que aplica la versión nueva de madrugada. Viene apagado: con el botón decides tú cuándo.

**Lo que tarda.** Hasta 2 minutos en recibir la orden, como la wifi: el aviso era cada 5 y se bajó a 2 al probarlo (23 dic 2026).

## 5. Sin teclear nada (fase 3, opcional)

- **Emparejar desde la red «Vitalai base».** Sin token, la base abre su red y la página pide la wifi y **el código de la web**. Así se da de alta solo con el móvil.
- **Primer arranque con Imager.** Se ponen usuario, wifi y Raspberry Pi Connect en las opciones de Imager, más un script de primer arranque que ejecute el instalador. Antes hay que probar qué versión de Imager lo admite.

Aun así, la primera vez alguien tiene que grabar la tarjeta y encender la Raspberry. Desde la web sola no se puede, porque una tarjeta recién grabada no lleva nada que hable con vitalai.cat.

## 6. Seguridad

- La base sigue sin permisos de más. La parte con permisos solo hace una cosa fija (actualizar desde GitHub) y no recibe datos de la API.
- Se actualiza desde la rama `main`, así que a `main` solo llega lo probado, como hasta ahora.
- Códigos de un solo uso, cortos de vida, guardados con hash y con límite de intentos. El token se crea en la API y solo viaja una vez, por HTTPS.
- El token en la Raspberry, con permisos `600` y del usuario del servicio.
- Las órdenes «Actualizar» y «Reiniciar» las pueden dar el propietario y los editores. Un lector no ve los botones.

## 7. Por fases

| Fase | Qué | Migración |
|---|---|---|
| **1** | Versión visible, «Actualizar» y «Reiniciar» desde la web | **No** (ver abajo) |
| **2** | Emparejar con código e instalador de una línea | Sí: tabla `device_pairings` (`20261223100000_device_pairings`) |
| **3** | Emparejar desde la red «Vitalai base», actualizar sola, guía de Imager | No |

**La base de casa necesita una última actualización a mano** cuando salga la fase 1 (`git pull && sh instalar.sh`). Esa actualización instala la pieza que actualiza. Después, todo desde la web.

### Cómo quedó la fase 1 (22 dic 2026)

- **Sin migración.** La versión, el resultado de la última orden y la orden pedida se guardan en los valores del perfil (`device_software` y `device_command`, como ya se hace con la petición de wifi), no en columnas de `devices`. No hay nada que aplicar en la base de datos.
- **API:** `POST …/devices/:id/update` y `…/restart` (los puede dar quien edita la base). La respuesta del aviso y `GET /devices/config` traen `command`, solo mientras no se haya atendido y dentro de 30 minutos. El aviso de la base admite `software: { version, available, last }`.
- **Base:** `software.py` (versión, «disponible» y resultado), y `__main__.py` atiende cada orden una sola vez (se apunta en su cola, así que no se repite si se reinicia a media actualización). Reiniciar: termina de enviar y sale; `Restart=always` la arranca a los 10 s. Cuenta cómo salió una actualización en cuanto lo sabe, sin esperar al siguiente aviso.
- **Actualizar:** la base deja `/var/lib/vitalai/actualizar` con la fecha de la orden. `vitalai-update.path` lo ve y arranca `vitalai-update.service`, que ejecuta `/usr/local/lib/vitalai/actualizar.sh` (copia de `base-app/actualizar/`, solo editable por root). El script hace `git pull --ff-only` y `instalar.sh` como tu usuario, y espera a que la base arranque y siga en marcha 20 s; si no, `git reset --hard` a la versión anterior y la instala de nuevo. Deja el resultado en `orden.json`.
- **Versión nueva:** `vitalai-update-check.timer` (a los 3 minutos de arrancar y cada día) hace `git fetch` y apunta en `disponible` el último cambio de `base-app`.
- **Web:** en cada base, una línea con la versión y, con la base seleccionada por su botón de recarga, dos botones con su ventana: «Actualizar» y «Reiniciar». Con una orden pendiente, sus botones de confirmar quedan desactivados. (Al principio iban juntos en una ventana; se separaron el 24 dic 2026.)
- **Decisiones del punto 9, de momento:** «Actualizar sola» no está (queda para la fase 3); el aviso baja de 5 a 2 minutos; no hay reinicio de la Raspberry entera; se actualiza desde `main`.
- **Para estrenarlo:** primero publicar la API (acepta `software` en el aviso); después, **una vez a mano** en la Raspberry, `cd ~/vitalai/base-app && git pull && sh instalar.sh`. Eso instala la pieza que actualiza. Desde entonces, desde la web.

### Cómo quedó la fase 2 (23 dic 2026)

- **Sin token no hay base.** `python -m vitalai_base` espera (avisa una vez y mira cada 30 s) hasta que haya token, para que systemd no la reinicie en bucle. `python -m vitalai_base --pair CODIGO` canjea el código y guarda el token en `/var/lib/vitalai/token` (permisos 600, escritura atómica).
- **API:** `POST …/devices/pairings` (quien puede dar de alta bases; devuelve `K7MQ-3XPD` y su caducidad, 15 min) y `POST /devices/pair` (sin sesión, 10 intentos por minuto y por IP; mismo error para código inventado, caducado o usado). El código se guarda con hash y se canjea con una sola operación atómica, así que dos peticiones a la vez no lo usan dos veces. Los códigos caducados hace más de un día se limpian al pedir otro.
- **Web:** «Nueva base» pide el nombre y enseña la orden `curl -fsSL https://vitalai.cat/base/instalar.sh | sh -s -- CODIGO URL_API`, con «Copiar orden». La ventana espera y se cierra sola cuando la base sale en la lista. La dirección de la API la da `/api/base-url`. Desaparece la ventana del token.
- **Instalador:** `web-app/public/base/instalar.sh` (se sirve tal cual, sin pasar por el traductor de rutas). Instala `git` y `python3-venv`, baja solo `base-app`, escribe `base.toml` (o solo cambia la URL si ya existe), ejecuta `instalar.sh`, empareja y reinicia. Se rechaza con `sudo` y con una API que no sea `https://`. Sirve también para **emparejar otra vez**.
- **`npm run device -- add`** sigue existiendo, para emergencias.
- **Para estrenarlo:** primero publicar y **aplicar la migración**; después, en «Nueva base», copiar la orden en la Raspberry. Una base que ya estaba instalada necesita antes `git pull && sh instalar.sh` (o la fase 1), para tener `--pair`.

### Cómo quedó la fase 3 (24 dic 2026)

- **Actualizar sola, hecho.** Interruptor por base en la ventana «Actualizar {base}», **apagado de entrada**. La API guarda el valor (`device_auto_update`, sin migración) y lo manda a la base en la configuración (`autoUpdate`). La base, con él activado y una versión nueva más reciente que la suya, pide la actualización **entre las 3 y las 5 de la madrugada** (hora de la base) y **una sola vez por versión**: si falla y vuelve atrás, no lo reintenta cada noche, sino cuando salga otra.
- **Guía de Imager, hecha**, en el README de la base: nombre, usuario, wifi y SSH al grabar la tarjeta.
- **Emparejar desde la red «Vitalai base»: no se hace.** Para instalar la base hace falta internet, o sea, la wifi o el cable ya puestos, así que el caso «sin internet y sin emparejar» solo aparecería con una imagen de tarjeta preparada, que se descartó. Si algún día se hace esa imagen, se retoma: la página pediría la wifi y el código de la web, y la base canjearía el código en cuanto conectara.
- **Script de primer arranque con Imager: no se hace.** Cambia entre versiones de Imager y de Raspberry Pi OS y no se puede probar sin una tarjeta nueva. Con la guía y la orden de la web, son dos pasos.
- **Reiniciar la Raspberry entera: no se hace** (punto 9.3). «Reiniciar» reinicia el programa de la base; si el Bluetooth se cuelga de verdad, suele bastar.

Las migraciones las aplicas tú, como siempre.

## 8. Pruebas

- **Base** (`unittest`): sin token no lee nada; el token de `base.toml` manda sobre el de `/var/lib`; cada petición se atiende una vez; reiniciar cierra después de enviar lo pendiente; deja el archivo de actualizar.
- **API** (`devices.http.spec.ts`): códigos que caducan, de un solo uso y con límite de intentos; un lector no puede pedir códigos, ni actualizar ni reiniciar; la respuesta del aviso lleva las peticiones.
- **Web** (e2e con la API de prueba): «Nueva base» enseña la orden y pasa a «Conectada»; los botones «Actualizar» y «Reiniciar» y sus estados.
- **En una Raspberry de verdad**, solo tú: instalar desde cero con la orden, actualizar, el paso atrás si falla, y reiniciar.

## 9. Por decidir

1. ¿«Actualizar sola», apagado de entrada? **Sí, apagado** (hecho en la fase 3).
2. ¿Bajar el aviso a cada 2 minutos para que las órdenes lleguen antes? **Sí, hecho.**
3. ¿Botón para reiniciar **la Raspberry entera**, además de la base? Ayuda si se cuelga el Bluetooth, pero necesita otro permiso en la parte con privilegios. **No, de momento.**
4. ¿Actualizar desde `main`, o desde una etiqueta que pongas tú (`base-v3`), para elegir qué llega a la base? **Desde `main`.**
