#!/bin/sh
# Actualiza la base desde GitHub (MEJORAS-30). Lo arranca systemd, como root: nunca la base, que
# no puede cambiar su código ni usar sudo. Se instala en /usr/local/lib/vitalai, donde solo
# root puede cambiarlo.
#
#   actualizar.sh actualizar   descarga la versión nueva, la instala y, si no arranca, vuelve a la anterior
#   actualizar.sh comprobar    solo mira cuál es la última versión de la base (una vez al día)
#
# Lee /etc/vitalai/instalacion (lo escribe instalar.sh): USUARIO, CASA y DIR (la carpeta base-app).
set -u
. /etc/vitalai/instalacion
ESTADO=/var/lib/vitalai

como() { runuser -u "$USUARIO" -- env HOME="$CASA" "$@"; }
repo() { como git -C "$DIR" "$@"; }

# La versión es el último cambio de la carpeta de la base, no del repositorio entero.
version() { repo log -1 --format=%h -- . 2>/dev/null; }

escribir() { # texto archivo: entero o nada
  printf '%s\n' "$1" > "$2.tmp" && mv "$2.tmp" "$2" && chmod 644 "$2"
}

comprobar() {
  repo fetch -q origin 2>/dev/null || return 1
  ultima=$(repo log -1 --format=%h '@{u}' -- . 2>/dev/null) || return 1
  escribir "$ultima" "$ESTADO/disponible"
}

# resultado ok mensaje: cómo salió, para que la base lo cuente a la web.
resultado() {
  mensaje=$(printf '%s' "$2" | tr -d '"\\' | cut -c1-180)
  escribir "{\"kind\":\"update\",\"at\":\"$FECHA\",\"ok\":$1,\"version\":\"$(version)\",\"message\":\"$mensaje\"}" "$ESTADO/orden.json"
}

instalar() { como sh -c "cd '$DIR' && sh instalar.sh"; }

# Arrancada y sin caerse un rato: una versión mala suele caerse al empezar.
sana() {
  sleep 10
  for _ in 1 2 3 4 5 6; do
    if systemctl is-active --quiet vitalai-base; then
      sleep 10
      systemctl is-active --quiet vitalai-base && return 0
    fi
    sleep 10
  done
  return 1
}

actualizar() {
  FECHA=$(cat "$ESTADO/actualizar" 2>/dev/null)
  [ -n "$FECHA" ] || FECHA=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
  rm -f "$ESTADO/actualizar"
  antes=$(repo rev-parse HEAD) || { resultado false "No se encuentra la copia de GitHub"; return 1; }

  if ! salida=$(repo pull --ff-only 2>&1); then
    resultado false "No se ha podido descargar: $(printf '%s' "$salida" | tail -n 1)"
    return 1
  fi
  if ! instalar >/dev/null 2>&1 || ! sana; then
    repo reset -q --hard "$antes"
    instalar >/dev/null 2>&1
    resultado false "La versión nueva no arrancó: se ha vuelto a la anterior"
    return 1
  fi
  resultado true ""
  comprobar
}

case "${1:-}" in
  actualizar) actualizar ;;
  comprobar) comprobar ;;
  *) echo "uso: actualizar.sh actualizar|comprobar" >&2; exit 2 ;;
esac
