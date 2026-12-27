# Mejoras — vigésimo segunda revisión: configurar la base desde la web

Objetivo: que la base de casa (MEJORAS-11) se configure entera desde vitalai.cat, sin entrar en la Raspberry, y se pueda cambiar desde cualquier sitio.

**Punto de partida (15 dic 2026):** MEJORAS-11 está en producción hasta su fase 5. La base lee la banda, vigila el pulso, avisa al móvil y se gestiona desde Ajustes → Bases. Pero:
- La banda se elige escribiendo su nombre en `/etc/vitalai/base.toml` por SSH.
- Los cambios de opciones y umbrales tardan hasta una hora en llegar a la base, o hay que reiniciarla.

Con la base lejos, en otra casa, ninguna de las dos cosas sirve.

**Decidido el 15 dic:** se configura desde vitalai.cat, no con una web propia en la Raspberry. Una web en la Raspberry solo se abre desde la misma wifi (no se podría cambiar nada desde fuera), y sería otro servidor y otra contraseña que mantener.

**Qué queda en la Raspberry:** solo la URL de la API y el token, puestos una vez por SSH antes de llevarla. Y la wifi de la casa (punto 4).

---

## 1. La base informa de los aparatos que ve

- Antes de cada heartbeat, la base busca durante 10 s los aparatos cercanos y envía `nearby`: nombre, dirección y tipo de cada uno.
- **Solo aparatos de salud:** los que anuncian el servicio de pulso (`0x180D`). Los móviles, relojes o auriculares de los vecinos no se envían.
- Mientras no tenga ningún aparato conectado, el heartbeat va cada minuto en vez de cada 5: al configurarla, la lista aparece enseguida.
- Hay que probar que buscar con la banda conectada no la desconecta (en la Raspberry, el wifi y el Bluetooth comparten antena).

## 2. Se eligen en Ajustes → Bases

- En cada base, **«Aparatos»**: el elegido y la lista de los que ve, con «Visto hace 2 min». Se toca uno para elegirlo y se puede quitar.
- Una banda por base.
- También se puede escribir a mano una que la base aún no vea: parte de su nombre o su código Bluetooth.
- **Con el móvil** (Chrome en Android): «Buscar desde aquí» abre la lista del navegador y guarda el nombre de la elegida. El navegador no da la dirección Bluetooth, así que la base la encuentra por el nombre.
- Solo el propietario y los editores pueden cambiarlo, como el resto de la base.
- La base se queda con el elegido por su dirección; si no la encuentra (algunos aparatos la cambian), por el nombre.
- **Sin nada elegido**, la base no lee nada (ver punto 5; antes leía la primera banda que aparecía).
- La ventana para elegir sigue MODALES.md.

## 3. Los cambios llegan en minutos

- La respuesta del heartbeat trae la configuración entera (opciones, umbrales, medidas y aparatos elegidos), que es pequeña. La base la guarda y la aplica al momento.
- Así cualquier cambio en la web llega en 5 minutos como mucho (1 si está sin aparato), y `GET /devices/config` solo hace falta al arrancar.
- **Esquema:** en `Device`, `nearby` (JSON, lo último que informó la base, con su hora) y `band` (JSON, la elegida: dirección y nombre). Migración `20261216100000_device_band`.

## 4. La wifi de la casa

Sin wifi, la base no llega a la API: no se puede cambiar desde vitalai.cat. Y quien la use puede no tener acceso a la Raspberry. Decidido el 17 dic:

- **Cuándo abre su red:** si lleva 90 s sin wifi (otro router, otra contraseña) o cuando se pide en Ajustes → Bases con el engranaje de la base (le llega en 2 minutos como mucho). Crea la red **«Vitalai base»**, con contraseña, durante 10 minutos; si pasa el tiempo, vuelve a buscar las redes que conoce.
- **La página:** al conectar el móvil se abre sola (o en `http://10.42.0.1`). Pide la wifi (las que ve, o escrita a mano) y su contraseña. Si falla, vuelve a abrir la red y lo dice.
- **La contraseña de esa red es la llave:** sin internet, la base no puede comprobar la contraseña de Vitalai. Son 12 letras que salen del token, y la web las enseña solo a propietarios y editores. No cambia hasta que se vuelve a enlazar la base, así que se puede dictar por teléfono. Además cifra (WPA2) lo que se escribe en la página. Hasta el 27 dic 2026 la red era abierta y la página pedía un código de 6 caracteres: la contraseña de la wifi viajaba sin cifrar.
- **Qué pasa mientras:** la base deja de enviar (la wifi propia y la de la casa no pueden estar a la vez). Las mediciones esperan en la cola.
- **Sin migración:** la petición se guarda en los ajustes del perfil y llega en la configuración (`wifiRequest`, vale 30 minutos; cada una abre la red una vez).
- **Probada en una Raspberry real (17 dic):** petición desde la web, red «Vitalai base», página y conexión a la wifi. Depende de NetworkManager, de `dnsmasq-base` y de una regla de polkit, que instala `instalar.sh`. Un fallo al conectar con `nmcli device wifi connect` (perfil de netplan sin seguridad) se resolvió usando un perfil propio, `vitalai-wifi`, que no toca las redes guardadas.
- **La página** (`wifi_page.py`) tiene el aspecto de la web, selector ES/CA y modo oscuro, y va entera dentro del HTML porque la base la sirve sin internet.
- **Límites:** la Zero 2 W solo usa wifi de 2,4 GHz; la red de la base solo existe unos minutos y solo sirve para esto.

## 5. Varios aparatos por base

En cada base se pueden añadir varios aparatos en la web. La base se conecta sola a cada uno cuando lo ve, y a varios a la vez.

- **Tipos**, solo con el formato Bluetooth estándar:

| Aparato | Servicio | Qué envía |
|---|---|---|
| Banda de pulso | `0x180D` | Pulso continuo, como hoy |
| Tensiómetro | `0x1810` | Tensión y pulso, una medición por uso |
| Pulsioxímetro | `0x1822` | Oxígeno y pulso |
| Báscula | `0x181D` | Peso, una medición por uso |

- **El tipo se detecta solo** por el servicio que anuncia el aparato: no se asigna a mano.
- **Añadir:** «Añadir aparato» en la base muestra los que ve, con su tipo. También se puede buscar desde el navegador o escribir el nombre o código.
- **Pausar avisos:** en cada aparato.
- **Todos envían al perfil de la base.** Dos personas no pueden compartir base: se mezclarían sus datos.
- **Sin nada añadido, la base no lee nada** (decidido el 15 dic, ya en uso): no hay modo automático, así que quitar un aparato basta para que deje de leerlo.
- **Sin probar con aparatos reales** (salvo la banda): la lectura se programa siguiendo el estándar y se prueba con datos de ejemplo. Muchos modelos usan un sistema propio del fabricante y no funcionarán, y algunos tensiómetros exigen emparejarse antes.
- **Una medición por uso:** el tensiómetro, el pulsioxímetro y la báscula guardan una sola medición cada vez que se conectan.
- **Esquema:** `peripherals` (lista: tipo, dirección, nombre y pausa). Migración `20261217100000_device_peripherals`, que copia la banda ya elegida. La columna `band` se borrará en una migración posterior, para no romper la API en marcha mientras se despliega.

## 6. Fases

1. **Elegir los aparatos desde la web** (puntos 1 a 3; hecha y probada en la Raspberry con la banda, 17 dic): API, migración, base y Ajustes → Bases, con sus tests. Prueba con tu Raspberry y la banda.
2. **Varios aparatos** (punto 5; hecha. Probada con la banda y con la conexión en paralelo; el tensiómetro, el pulsioxímetro y la báscula, solo con datos de ejemplo): API, migración, base y web, con sus tests.
3. **Wifi** (punto 4; hecha y probada, 17 dic): botón en Ajustes → Bases (hoy, el engranaje), red propia y página.

## 7. Decisiones

1. **Dónde se configura:** en vitalai.cat (decidido el 15 dic).
2. **Wifi sin contraseña conocida:** la red propia de la base queda para más adelante.
3. **Pausa de avisos** (15 dic): un interruptor en cada base, junto a su banda, sin tiempo límite, no «1 hora para hacer ejercicio»; se pausa por cualquier motivo y dura hasta que se quite.
