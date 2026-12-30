# Base de Vitalai

Programa de la Raspberry Pi que lee los dispositivos Bluetooth y envía las mediciones (MEJORAS-11 y 22).

Lee bandas de pulso, tensiómetros, pulsioxímetros, básculas (también las de composición corporal), glucómetros y termómetros que usen el **formato Bluetooth estándar**, varios a la vez. Glucosa, temperatura y composición corporal solo se guardan si el perfil tiene activadas esas medidas. Solo la banda está probada con un dispositivo real; los demás, con datos de ejemplo. Un pulsioxímetro que se deja puesto se guarda cada cierto rato (el mismo «Guardar en el historial cada» del pulso), o antes si el oxígeno baja 3 puntos. Muchos modelos usan un sistema propio del fabricante y no funcionarán.

## Grabar la tarjeta

Con Raspberry Pi Imager, en una tarjeta nueva. Elige «Raspberry Pi OS Lite (64 bit)» y, en los ajustes de personalización (el engranaje, o «Editar ajustes»), pon lo que ahorra teclear después:

- **Nombre del equipo:** `vitalai-base`.
- **Usuario y contraseña:** el usuario `vital`, o el que prefieras (el instalador usa el usuario con el que lo ejecutas).
- **Wifi:** el nombre y la contraseña de tu casa (solo 2,4 GHz) y el país.
- **Servicios:** activar SSH, con contraseña. Si tu versión de Imager lo ofrece, también Raspberry Pi Connect.

Se enciende con la tarjeta puesta, se espera un par de minutos y se entra por SSH (`ssh vital@vitalai-base.local`, o con la dirección IP si el nombre no se resuelve). Ya solo queda lo de abajo.

## Preparar la Raspberry

Desde la web: Ajustes → Bases → **«Nueva base»**. Se pone el nombre y sale una orden con un código dentro (vale 15 minutos y una sola vez). Se pega en la Raspberry, por SSH o por la consola de Raspberry Pi Connect:

```sh
curl -fsSL https://vitalai.cat/base/instalar.sh | sh -s -- K7MQ-3XPD https://URL-DE-LA-API
```

Con el usuario normal, sin `sudo` (él lo pide cuando lo necesita). Instala lo que falta, baja solo `base-app`, la instala y la empareja: en la web aparece la base sola. Se puede repetir: sirve también para **emparejar otra vez** una base cuyo token ya no vale (revocada, o con el perfil borrado). Si la tarjeta SD es nueva y la base sigue en la web, usa su botón «Volver a enlazar»: conserva el nombre, los dispositivos y el historial. Antes, en una Raspberry nueva:

```sh
sudo apt update && sudo apt full-upgrade -y
```

El token no se ve nunca: la base lo canjea por el código y lo guarda en `/var/lib/vitalai/token`, que solo puede leer su usuario.

### A mano (sin la orden de la web)

```sh
sudo apt install -y git python3-venv
git clone --filter=blob:none --sparse https://github.com/JordiGL/sistema-salud.git vitalai
cd vitalai
git sparse-checkout set base-app    # solo esta carpeta: la web y la API no se bajan
cd base-app
sh instalar.sh                      # la primera vez solo crea /etc/vitalai/base.toml
nano /etc/vitalai/base.toml         # la URL de la API
sh instalar.sh
.venv/bin/python -m vitalai_base --pair CODIGO    # el código lo da la web
```

También vale poner a mano un token en `base.toml` (`token = "vtl_..."`), que se crea desde un ordenador con acceso a la base de datos, en `api-app`: `npm run device -- add <id-del-perfil> "Casa"`. El emparejado desde la web manda sobre ese.

### Si ya se clonó el repositorio entero

Para que deje en el disco solo `base-app` y los `git pull` no bajen la web ni la API, una sola vez:

```sh
cd ~/vitalai
git sparse-checkout set base-app
git config remote.origin.promisor true
git config remote.origin.partialclonefilter blob:none
```

No toca `/etc/vitalai/base.toml` ni el `.venv`. Se actualiza igual que siempre (ver «Día a día»).

## Cambiar la wifi o volver a enlazarla

Sin acceso a la Raspberry: en la web, Ajustes → Bases → el engranaje de la base (o, si se ha quedado sin wifi, sola al cabo de 90 s). La base abre la red **«Vitalai base»**; su contraseña sale al pulsar el engranaje y es siempre la misma. Al conectar un móvil cercano se abre una página (o `http://10.42.0.1`) donde se elige la wifi y se escribe su contraseña. Solo wifi de 2,4 GHz.

En la misma página, **«Enlazar»** la enlaza con un código de la web («Volver a enlazar»), sin terminal. Si la API ya no la acepta (revocada, o enlazada otra en su lugar), abre la red ella sola y solo ofrece eso.

Con acceso: `sudo nmcli device wifi connect "RED" password "CLAVE"`.

Probado en una Raspberry real. Si no funciona, `journalctl -u vitalai-base -f` dice por qué.

## Día a día

| Para | Orden |
|---|---|
| Ver qué hace | `journalctl -u vitalai-base -f` |
| Ver los dispositivos cercanos | `.venv/bin/python -m vitalai_base --scan` |
| Añadir dispositivos | En la web: Ajustes → Bases |
| Actualizar | En la web: Ajustes → Bases → botón de recarga de la base. A mano: `cd ~/vitalai/base-app && git pull && sh instalar.sh` |
| Reiniciar | En la web, en el mismo sitio. A mano: `sudo systemctl restart vitalai-base` |
| Parar | `sudo systemctl stop vitalai-base` |

La banda solo admite **una conexión a la vez**: con la base en marcha, el móvil no la verá, y al revés.

Solo lee los dispositivos añadidos en la web (Ajustes → Bases): sin ninguno, no se conecta a nada. Algunos tensiómetros exigen emparejarse: la base lo intenta sola y, si no puede, se hace una vez con `bluetoothctl` (`pair <dirección>`).

## Tests

```sh
python -m unittest discover -s tests -t .
```
