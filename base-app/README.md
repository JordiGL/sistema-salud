# Base de Vitalai

Programa de la Raspberry Pi que lee la banda de pulso y envía las mediciones (MEJORAS-11).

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
| Ver las bandas cercanas | `.venv/bin/python -m vitalai_base --scan` |
| Elegir la banda | En la web: Ajustes → Base en casa |
| Actualizar | `git pull && sh instalar.sh` |
| Parar | `sudo systemctl stop vitalai-base` |

La banda solo admite **una conexión a la vez**: con la base en marcha, el móvil no la verá, y al revés.

## Tests

```sh
python -m unittest discover -s tests -t .
```
