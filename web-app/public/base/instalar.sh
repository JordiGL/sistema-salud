#!/bin/sh
# Instala la base de Vitalai en una Raspberry, o la empareja otra vez si ya estaba instalada.
# La orden completa, con el código, la da la web: Ajustes → Bases → «Nueva base».
#
#   curl -fsSL https://vitalai.cat/base/instalar.sh | sh -s -- CODIGO https://URL-DE-LA-API
#
# Hace lo mismo que base-app/README.md, sin tocar ningún archivo a mano. Se puede repetir.
set -e

codigo=${1:-}
api=${2:-}
if [ -z "$codigo" ] || [ -z "$api" ]; then
  echo "Falta el código o la dirección de la API: copia la orden entera de la web (Ajustes → Bases → Nueva base)." >&2
  exit 1
fi
case "$api" in
  https://*) ;;
  *) echo "La dirección de la API tiene que empezar por https://" >&2; exit 1 ;;
esac
if [ "$(id -u)" -eq 0 ]; then
  echo "No lo ejecutes con sudo ni como root: usa tu usuario (el script pide sudo cuando lo necesita)." >&2
  exit 1
fi

echo "1/4 Preparando el sistema…"
sudo apt-get update -q
sudo apt-get install -y -q git python3-venv

echo "2/4 Bajando solo el programa de la base…"
if [ -d "$HOME/vitalai/.git" ]; then
  git -C "$HOME/vitalai" pull --ff-only -q
else
  git clone -q --filter=blob:none --sparse https://github.com/JordiGL/sistema-salud.git "$HOME/vitalai"
fi
git -C "$HOME/vitalai" sparse-checkout set base-app

echo "3/4 Instalando…"
sudo mkdir -p /etc/vitalai
if [ ! -f /etc/vitalai/base.toml ]; then
  printf 'api_url = "%s"\ndata_path = "/var/lib/vitalai/vitalai.db"\n' "$api" | sudo tee /etc/vitalai/base.toml > /dev/null
  sudo chown "$(id -un)" /etc/vitalai/base.toml
  sudo chmod 600 /etc/vitalai/base.toml
else
  sudo sed -i "s|^api_url = .*|api_url = \"$api\"|" /etc/vitalai/base.toml
fi
cd "$HOME/vitalai/base-app"
sh instalar.sh

echo "4/4 Emparejando con la web…"
.venv/bin/python -m vitalai_base --pair "$codigo" /etc/vitalai/base.toml
sudo systemctl restart vitalai-base
echo "Listo: la base ya sale en la web (Ajustes → Bases). Para ver lo que hace: journalctl -u vitalai-base -f"
