# Mejoras — vigésimo segunda revisión: configurar la base desde la web

Objetivo: que la base de casa (MEJORAS-11) se configure entera desde vitalai.cat, sin entrar en la Raspberry, y se pueda cambiar desde cualquier sitio.

**Punto de partida (15 dic 2026):** MEJORAS-11 está en producción hasta su fase 5. La base lee la banda, vigila el pulso, avisa al móvil y se gestiona desde Ajustes → Base en casa. Pero:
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

## 2. Se eligen en Ajustes → Base en casa

- En cada base, **«Aparatos»**: el elegido y la lista de los que ve, con «Visto hace 2 min». Se toca uno para elegirlo y se puede quitar.
- Una banda por base.
- Solo el propietario y los editores pueden cambiarlo, como el resto de la base.
- La base se queda con el elegido por su dirección; si no la encuentra (algunos aparatos la cambian), por el nombre.
- **Sin nada elegido**, sigue como hoy: el `band` de `base.toml` y, si tampoco hay, la primera banda que aparezca.
- La ventana para elegir sigue MODALES.md.

## 3. Los cambios llegan en minutos

- La respuesta del heartbeat trae la configuración entera (opciones, umbrales, medidas y aparatos elegidos), que es pequeña. La base la guarda y la aplica al momento.
- Así cualquier cambio en la web llega en 5 minutos como mucho (1 si está sin aparato), y `GET /devices/config` solo hace falta al arrancar.
- **Esquema:** en `Device`, `nearby` (JSON, lo último que informó la base, con su hora) y `band` (JSON, la elegida: dirección y nombre). Migración `20261216100000_device_band`.

## 4. La wifi de la casa

No se puede hacer desde vitalai.cat: sin wifi, la base no llega a la API.

- **Si se sabe la contraseña**, se añade antes de llevarla (`nmcli`). La Raspberry guarda varias redes y se conecta a la que encuentre.
- **Si no**, más adelante: cuando no encuentre ninguna red conocida, la base crea la suya («Vitalai base») con una página para elegir la wifi. Es lo único que necesitaría una web en la Raspberry, y solo en ese momento. No entra en esta fase.

## 5. Fases

1. **Elegir los aparatos desde la web** (puntos 1 a 3; hecha, falta la migración, desplegar y probar en la Raspberry): API, migración, base y Ajustes → Base en casa, con sus tests. Prueba con tu Raspberry y la banda.

## 6. Decisiones

1. **Dónde se configura:** en vitalai.cat (decidido el 15 dic).
2. **Wifi sin contraseña conocida:** la red propia de la base queda para más adelante.
