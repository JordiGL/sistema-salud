# Base de Vitalai

Programa de la Raspberry Pi que lee los aparatos Bluetooth y envía las mediciones (MEJORAS-11 y 22).

Lee bandas de pulso, tensiómetros, pulsioxímetros, básculas (también las de composición corporal), glucómetros y termómetros que usen el **formato Bluetooth estándar**, varios a la vez. Glucosa, temperatura y composición corporal solo se guardan si el perfil tiene activadas esas medidas. Solo la banda está probada con un aparato real; los demás, con datos de ejemplo. Muchos modelos usan un sistema propio del fabricante y no funcionarán.

## Preparar la Raspberry

```sh
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y git python3-venv
git clone --filter=blob:none --sparse https://github.com/JordiGL/sistema-salud.git vitalai
cd vitalai
git sparse-checkout set base-app    # solo esta carpeta: la web y la API no se bajan
cd base-app
sh instalar.sh                      # la primera vez solo crea /etc/vitalai/base.toml
nano /etc/vitalai/base.toml         # URL de la API y token
sh instalar.sh
```

### Si ya se clonó el repositorio entero

Para que deje en el disco solo `base-app` y los `git pull` no bajen la web ni la API, una sola vez:

```sh
cd ~/vitalai
git sparse-checkout set base-app
git config remote.origin.promisor true
git config remote.origin.partialclonefilter blob:none
```

No toca `/etc/vitalai/base.toml` ni el `.venv`. Se actualiza igual que siempre (ver «Día a día»).

El token se crea desde un ordenador con acceso a la base de datos, en `api-app`:

```sh
npm run device -- list
npm run device -- add <id-del-perfil> "Casa"
```

## Cambiar la wifi

Sin acceso a la Raspberry: en la web, Ajustes → Bases → «Cambiar wifi» (o, si se ha quedado sin wifi, sola al cabo de 90 s). La base abre la red **«Vitalai base»**; desde un móvil cercano se abre una página (o `http://10.42.0.1`) donde se escribe el código de la base (se ve en esa misma pantalla), la wifi y su contraseña. Solo wifi de 2,4 GHz.

Con acceso: `sudo nmcli device wifi connect "RED" password "CLAVE"`.

Sin probar en una Raspberry real. Si no funciona, `journalctl -u vitalai-base -f` dice por qué.

## Día a día

| Para | Orden |
|---|---|
| Ver qué hace | `journalctl -u vitalai-base -f` |
| Ver los aparatos cercanos | `.venv/bin/python -m vitalai_base --scan` |
| Añadir aparatos | En la web: Ajustes → Bases |
| Actualizar | En la web: Ajustes → Bases → botón de recarga de la base. A mano: `cd ~/vitalai/base-app && git pull && sh instalar.sh` |
| Reiniciar | En la web, en el mismo sitio. A mano: `sudo systemctl restart vitalai-base` |
| Parar | `sudo systemctl stop vitalai-base` |

La banda solo admite **una conexión a la vez**: con la base en marcha, el móvil no la verá, y al revés.

Solo lee los aparatos añadidos en la web (Ajustes → Bases): sin ninguno, no se conecta a nada. Algunos tensiómetros exigen emparejarse: la base lo intenta sola y, si no puede, se hace una vez con `bluetoothctl` (`pair <dirección>`).

## Tests

```sh
python -m unittest discover -s tests -t .
```
