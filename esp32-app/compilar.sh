#!/bin/sh
# Compila (o lo que se le pida: `sh compilar.sh -t upload`). Quita MSYSTEM porque las
# herramientas de Espressif se niegan a trabajar desde Git Bash.
PIO="$HOME/.platformio/penv/Scripts/pio.exe"
[ -x "$PIO" ] || PIO=pio
cd "$(dirname "$0")" && exec env -u MSYSTEM "$PIO" run "$@"
