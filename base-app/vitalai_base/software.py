"""El programa de la base: qué versión lleva, si hay otra y las órdenes de actualizar o reiniciar (MEJORAS-30).

La base no puede cambiar su propio código ni usar `sudo` (ver vitalai-base.service). Para actualizarse
solo deja un aviso (`actualizar`) en su carpeta: lo ve otra pieza de systemd, aparte y con permisos
(actualizar/actualizar.sh), que descarga la versión nueva, la instala y deja el resultado en `orden.json`.
"""

import json
import logging
import os
import subprocess
from pathlib import Path

log = logging.getLogger("vitalai")

#: La carpeta de la base (base-app): la versión es el último cambio de esta carpeta, no del repositorio.
HERE = Path(__file__).resolve().parent.parent


class Software:
    def __init__(self, folder: str, repo: Path = HERE, network_password: str = ""):
        self.folder = Path(folder)
        self.network_password = network_password
        self.repo = repo
        self._version: str | None = None
        self._looked = False

    def version(self) -> str | None:
        """Una vez: cambia al actualizar, y entonces la base se reinicia."""
        if not self._looked:
            self._looked = True
            try:
                out = subprocess.run(["git", "-C", str(self.repo), "log", "-1", "--format=%h", "--", "."],
                                     capture_output=True, text=True, timeout=10, check=True).stdout.strip()
                self._version = out or None
            except (OSError, subprocess.SubprocessError):
                self._version = None  # sin git o sin repositorio (pruebas en el ordenador)
        return self._version

    def available(self) -> str | None:
        """La versión más nueva de GitHub, si es más nueva que la que lleva (la apunta la comprobación diaria)."""
        try:
            latest = (self.folder / "disponible").read_text().strip()
        except OSError:
            return None
        if not latest or latest == self.version():
            return None
        # Apuntada hace tiempo, puede ser anterior a la que lleva (se actualizó a mano): no es una nueva.
        try:
            included = subprocess.run(["git", "-C", str(self.repo), "merge-base", "--is-ancestor", latest, "HEAD"],
                                      capture_output=True, timeout=10).returncode == 0
        except (OSError, subprocess.SubprocessError):
            included = False
        return None if included else latest

    def last(self) -> dict | None:
        """Cómo salió la última orden: {kind, at, ok, version?, message?}."""
        try:
            data = json.loads((self.folder / "orden.json").read_text())
        except (OSError, ValueError):
            return None
        keys = ("kind", "at", "ok", "version", "message")
        if not isinstance(data, dict) or data.get("kind") not in ("update", "restart") or not data.get("at"):
            return None
        return {key: data[key] for key in keys if data.get(key) not in (None, "")}

    def status(self) -> dict:
        """Lo que se cuenta a la API en cada aviso."""
        status = {"version": self.version(), "available": self.available(), "last": self.last(),
                  # La contraseña de su red «Vitalai base»: la web la enseña.
                  "networkPassword": self.network_password}
        return {key: value for key, value in status.items() if value}

    def request_update(self, at: str) -> None:
        """Pide la actualización: lo que hay en el archivo es la fecha de la orden, para contar cómo salió."""
        self._write("actualizar", at)
        log.info("Actualización pedida desde la web")

    def record(self, kind: str, at: str, ok: bool = True, message: str = "") -> None:
        data = {"kind": kind, "at": at, "ok": ok, "version": self.version(), "message": message}
        self._write("orden.json", json.dumps({k: v for k, v in data.items() if v not in (None, "")}))

    def _write(self, name: str, text: str) -> None:
        """Entero o nada: quien lo lee (la otra pieza, o la propia base) nunca ve la mitad."""
        temp = self.folder / f".{name}.tmp"
        temp.write_text(text + "\n")
        os.replace(temp, self.folder / name)
