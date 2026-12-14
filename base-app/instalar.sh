#!/bin/sh
# Instala o actualiza la base en la Raspberry. Desde base-app:  sh instalar.sh
set -e
dir=$(pwd)
user=$(id -un)

python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt

sudo mkdir -p /etc/vitalai
if [ ! -f /etc/vitalai/base.toml ]; then
  sudo install -m 600 -o "$user" base.toml.ejemplo /etc/vitalai/base.toml
  echo "Rellena /etc/vitalai/base.toml y vuelve a ejecutar este script."
  exit 0
fi

sed "s|__USER__|$user|g; s|__DIR__|$dir|g" vitalai-base.service | sudo tee /etc/systemd/system/vitalai-base.service > /dev/null
sudo rfkill unblock bluetooth
sudo systemctl daemon-reload
sudo systemctl enable vitalai-base
sudo systemctl restart vitalai-base
echo "En marcha. Para ver lo que hace: journalctl -u vitalai-base -f"
