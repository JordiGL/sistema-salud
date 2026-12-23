"""Ajustes de la base: los locales (base.toml) y los del perfil, que llegan de la API."""

import os
import tomllib
from dataclasses import dataclass
from pathlib import Path

from .monitor import Settings


@dataclass(frozen=True)
class Local:
    api_url: str
    #: None: la base aún no está emparejada (MEJORAS-30).
    token: str | None
    data_path: str


def token_path(data_path: str) -> Path:
    """Donde se guarda el token de una base emparejada desde la web: en su carpeta, la única donde escribe."""
    return Path(os.path.dirname(os.path.abspath(data_path))) / "token"


def load_local(path: str) -> Local:
    with open(path, "rb") as file:
        raw = tomllib.load(file)
    api_url = raw["api_url"].rstrip("/")
    # El token no puede viajar sin cifrar.
    if not api_url.startswith("https://") and not api_url.startswith("http://localhost"):
        raise ValueError("api_url tiene que empezar por https://")
    data_path = raw.get("data_path", "vitalai.db")
    # El emparejado manda: así, al emparejar otra vez una base cuyo token ya no vale, no hay que tocar base.toml.
    try:
        token = token_path(data_path).read_text().strip() or raw.get("token")
    except OSError:
        token = raw.get("token")
    return Local(api_url, token, data_path)


def settings_from(remote: dict | None) -> Settings:
    """Lo que envía GET /devices/config. Sin ello (nunca hubo conexión) no se avisa."""
    if not remote:
        return Settings()
    options = remote["options"]
    pulse = remote["thresholds"]["pulse"]

    def limits(level: str):
        return (pulse[level]["min"], pulse[level]["max"])

    watched = "pulse" in remote["measures"]
    return Settings(
        history_minutes=options["historyMinutes"],
        sustained_minutes=options["sustainedMinutes"],
        warning=limits("warning") if watched else (None, None),
        danger=limits("danger") if watched else (None, None),
    )
