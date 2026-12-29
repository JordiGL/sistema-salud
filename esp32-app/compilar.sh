#!/bin/sh
# Compila (o lo que se le pida: `sh compilar.sh -t upload`). Quita MSYSTEM porque las
# herramientas de Espressif se niegan a trabajar desde Git Bash. En UTF-8, porque su barra de
# progreso falla si la salida no va a una ventana.
PIO="$HOME/.platformio/penv/Scripts/pio.exe"
[ -x "$PIO" ] || PIO=pio
cd "$(dirname "$0")" && exec env -u MSYSTEM PYTHONUTF8=1 "$PIO" run "$@"
