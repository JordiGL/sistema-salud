"""Emparejar la base con la web (MEJORAS-30): se canjea el código que da la web por el token.

    python -m vitalai_base --pair K7MQ-3XPD [/etc/vitalai/base.toml]

Lo ejecuta el instalador. El token se guarda en la carpeta de la base (token_path), con permisos 600.
"""

import os

import httpx

from .config import load_local, token_path


class PairingError(Exception):
    """Lo que se le dice a quien instala; nunca incluye el token. `notice`: lo que dice la página de la base."""

    def __init__(self, message: str, notice: str = "no_api"):
        super().__init__(message)
        self.notice = notice


def pair(config_path: str, code: str, transport: httpx.BaseTransport | None = None) -> str:
    local = load_local(config_path)
    try:
        with httpx.Client(timeout=20, transport=transport) as client:
            response = client.post(f"{local.api_url}/devices/pair", json={"code": code})
    except httpx.HTTPError as error:
        raise PairingError(f"No se ha podido hablar con la API ({type(error).__name__}).") from error
    if response.status_code == 400:
        raise PairingError("El código no vale: puede haber caducado (15 minutos) o ya estar usado. Pide otro en la web.",
                           "bad_code")
    if response.status_code == 429:
        raise PairingError("Demasiados intentos: espera un minuto.")
    if response.status_code != 200:
        raise PairingError(f"La API ha respondido {response.status_code}.")
    token = response.json()["token"]
    path = token_path(local.data_path)
    temp = path.with_name(".token.tmp")
    # Con permisos 600 desde que se crea: nadie más lo llega a leer.
    descriptor = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(descriptor, "w") as file:
        file.write(token + "\n")
    os.replace(temp, path)
    return str(path)
