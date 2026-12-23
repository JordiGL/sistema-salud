#!/bin/sh
# Instala o actualiza la base en la Raspberry. Desde base-app:  sh instalar.sh
set -e
dir=$(pwd)
user=$(id -un)

python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt

sudo mkdir -p /etc/vitalai
# Donde la base guarda su cola y, emparejada desde la web, su token: ya, para poder emparejar antes de arrancar.
sudo mkdir -p /var/lib/vitalai
sudo chown "$user" /var/lib/vitalai
if [ ! -f /etc/vitalai/base.toml ]; then
  sudo install -m 600 -o "$user" base.toml.ejemplo /etc/vitalai/base.toml
  echo "Rellena /etc/vitalai/base.toml y vuelve a ejecutar este script."
  exit 0
fi

# Poner la wifi desde el móvil (wifi.py): la red propia de la base, con todas las direcciones
# llevando a su página, y permiso para que la base gestione la red sin ser root.
sudo apt-get install -y -q dnsmasq-base
sudo mkdir -p /etc/NetworkManager/dnsmasq-shared.d
echo "address=/#/10.42.0.1" | sudo tee /etc/NetworkManager/dnsmasq-shared.d/vitalai.conf > /dev/null
cat <<REGLA | sudo tee /etc/polkit-1/rules.d/50-vitalai-wifi.rules > /dev/null
polkit.addRule(function(action, subject) {
  if (action.id.indexOf("org.freedesktop.NetworkManager.") == 0 && subject.user == "$user") {
    return polkit.Result.YES;
  }
});
REGLA

# Actualizar desde la web (MEJORAS-30): una pieza aparte, con permisos, que solo sabe hacer eso.
# La base solo deja un aviso en /var/lib/vitalai; esta lo ve y actualiza. El programa se copia a
# un sitio que solo root puede cambiar.
printf 'USUARIO=%s\nCASA=%s\nDIR=%s\n' "$user" "$HOME" "$dir" | sudo tee /etc/vitalai/instalacion > /dev/null
sudo mkdir -p /usr/local/lib/vitalai
sudo install -m 755 -o root -g root actualizar/actualizar.sh /usr/local/lib/vitalai/actualizar.sh
for unidad in vitalai-update.path vitalai-update.service vitalai-update-check.service vitalai-update-check.timer; do
  sudo install -m 644 -o root -g root "actualizar/$unidad" "/etc/systemd/system/$unidad"
done

sed "s|__USER__|$user|g; s|__DIR__|$dir|g" vitalai-base.service | sudo tee /etc/systemd/system/vitalai-base.service > /dev/null
sudo rfkill unblock bluetooth
sudo systemctl daemon-reload
sudo systemctl enable vitalai-base
# Sin --now en la que se está ejecutando (si lo arranca ella misma, no debe reiniciarse a media actualización).
sudo systemctl enable --now vitalai-update.path vitalai-update-check.timer
sudo systemctl restart vitalai-base
# Al día lo que se dice de la última versión (si se acaba de actualizar a mano, ya no es «nueva»).
sudo /usr/local/lib/vitalai/actualizar.sh comprobar || true
echo "En marcha. Para ver lo que hace: journalctl -u vitalai-base -f"
