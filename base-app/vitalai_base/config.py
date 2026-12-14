"""Ajustes de la base: los locales (base.toml) y los del perfil, que llegan de la API."""

import tomllib
from dataclasses import dataclass

from .monitor import Settings


@dataclass(frozen=True)
class Local:
    api_url: str
    token: str
    #: Parte del nombre Bluetooth de la banda, o su dirección. Vacío: la primera que aparezca.
    band: str
    data_path: str


def load_local(path: str) -> Local:
    with open(path, "rb") as file:
        raw = tomllib.load(file)
    api_url = raw["api_url"].rstrip("/")
    # El token no puede viajar sin cifrar.
    if not api_url.startswith("https://") and not api_url.startswith("http://localhost"):
        raise ValueError("api_url tiene que empezar por https://")
    return Local(api_url, raw["token"], raw.get("band", ""), raw.get("data_path", "vitalai.db"))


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
