# Base de Vitalai

Programa de la Raspberry Pi que lee los aparatos Bluetooth y envía las mediciones (MEJORAS-11 y 22).

Lee bandas de pulso, tensiómetros, pulsioxímetros y básculas que usen el **formato Bluetooth estándar**, varios a la vez. Solo la banda está probada con un aparato real; los demás, con datos de ejemplo. Muchos modelos usan un sistema propio del fabricante y no funcionarán.

## Preparar la Raspberry

```sh
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y git python3-venv
git clone https://github.com/JordiGL/sistema-salud.git vitalai
cd vitalai/base-app
sh instalar.sh                      # la primera vez solo crea /etc/vitalai/base.toml
nano /etc/vitalai/base.toml         # URL de la API y token
sh instalar.sh
```

El token se crea desde un ordenador con acceso a la base de datos, en `api-app`:

```sh
npm run device -- list
npm run device -- add <id-del-perfil> "Casa"
```

## Día a día

| Para | Orden |
|---|---|
| Ver qué hace | `journalctl -u vitalai-base -f` |
| Ver los aparatos cercanos | `.venv/bin/python -m vitalai_base --scan` |
| Añadir aparatos | En la web: Ajustes → Bases |
| Actualizar | `git pull && sh instalar.sh` |
| Parar | `sudo systemctl stop vitalai-base` |

La banda solo admite **una conexión a la vez**: con la base en marcha, el móvil no la verá, y al revés.

Solo lee los aparatos añadidos en la web (Ajustes → Bases): sin ninguno, no se conecta a nada. Algunos tensiómetros exigen emparejarse: la base lo intenta sola y, si no puede, se hace una vez con `bluetoothctl` (`pair <dirección>`).

## Tests

```sh
python -m unittest discover -s tests -t .
```
