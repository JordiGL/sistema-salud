"""Qué enviar de lo que lee la banda (MEJORAS-11, puntos 5 y 6).

Sin Bluetooth, red ni reloj propio: recibe lecturas con su hora y devuelve lo que hay que
enviar. Así se prueba con secuencias de ejemplo (tests/data/vigilancia.json), que servirán
también para una futura app de Android.
"""

from dataclasses import dataclass
from statistics import median

from .heart_rate import Reading, is_usable

#: Lecturas válidas que hacen falta para dar por bueno un minuto.
MIN_SAMPLES = 20
#: Sin contacto más de estos minutos: no la lleva puesta.
OFF_MINUTES = 5


@dataclass(frozen=True)
class Settings:
    history_minutes: int = 15
    sustained_minutes: int = 5
    #: Límites (mínimo, máximo) del pulso; None en un lado = sin límite. Sin límites no avisa.
    warning: tuple[int | None, int | None] = (None, None)
    danger: tuple[int | None, int | None] = (None, None)


@dataclass(frozen=True)
class Measurement:
    at: float
    pulse: int
    #: El pulso lleva fuera de rango el tiempo elegido.
    alert: bool


def _outside(value: float, limits: tuple[int | None, int | None]) -> bool:
    low, high = limits
    return (low is not None and value < low) or (high is not None and value > high)


class Monitor:
    def __init__(self, settings: Settings = Settings()):
        self.settings = settings
        self._minute: int | None = None
        self._samples: list[int] = []
        self._reset()

    def _reset(self) -> None:
        self._period: list[float] = []  # medianas desde la última del historial
        self._period_start: int | None = None
        self._out: list[float] = []  # medianas seguidas fuera de rango
        self._out_danger: list[float] = []
        self._sustained = False
        self._last_good: int | None = None

    def add(self, reading: Reading, now: float) -> list[Measurement]:
        sent = self.tick(now)
        if is_usable(reading):
            self._samples.append(reading.bpm)
        return sent

    def tick(self, now: float) -> list[Measurement]:
        """Cierra los minutos que hayan pasado (también si no llega ninguna lectura)."""
        minute = int(now // 60)
        sent: list[Measurement] = []
        if self._minute is None:
            self._minute = minute
        while self._minute < minute:
            sent += self._close(self._minute)
            self._minute += 1
        return sent

    def _close(self, minute: int) -> list[Measurement]:
        samples, self._samples = self._samples, []
        if len(samples) < MIN_SAMPLES:
            # Un hueco corta la racha fuera de rango.
            self._out, self._out_danger, self._sustained = [], [], False
            if self._last_good is not None and minute - self._last_good > OFF_MINUTES:
                self._reset()
            return []

        settings = self.settings
        value = median(samples)
        end = (minute + 1) * 60
        self._last_good = minute
        if self._period_start is None:
            self._period_start = minute
        self._period.append(value)

        out = _outside(value, settings.warning) or _outside(value, settings.danger)
        self._out = self._out + [value] if out else []
        self._out_danger = self._out_danger + [value] if _outside(value, settings.danger) else []
        if not out:
            self._sustained = False

        sent: list[Measurement] = []
        needed = settings.sustained_minutes
        # Al momento: al cumplir el tiempo fuera de rango, y otra vez si pasa a peligro.
        crossed = len(self._out) == needed or len(self._out_danger) == needed
        if crossed:
            self._sustained = True
            recent = self._out_danger if len(self._out_danger) == needed else self._out
            sent.append(Measurement(end, round(median(recent[-needed:])), True))

        if minute - self._period_start + 1 >= settings.history_minutes:
            # La del historial también lleva `alert` mientras siga fuera: la API decide la pausa.
            if not crossed:
                sent.append(Measurement(end, round(median(self._period)), self._sustained))
            self._period, self._period_start = [], None
        return sent
