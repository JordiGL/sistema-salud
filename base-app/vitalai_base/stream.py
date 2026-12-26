"""Qué guardar de un pulsioxímetro que se deja puesto.

No calla nunca: se lee un rato, se suelta y se vuelve a conectar, y cada vuelta sería un registro.
La primera se guarda siempre; mientras siga puesto, una cada «Historial» (lo elegido en la web para
el pulso) o antes si el oxígeno baja. Sin Bluetooth ni reloj propio, como monitor.py.
"""

#: Si vuelve antes de esto, es que sigue puesto.
GAP_SECONDS = 5 * 60
#: Bajada del oxígeno, en puntos, que se guarda sin esperar.
DROP = 3


class Stream:
    def __init__(self) -> None:
        #: Hasta cuándo se le vio enviando sin parar.
        self._seen: float | None = None
        self._saved_at = 0.0
        self._spo2: int | None = None

    def keep(self, now: float, sending: bool, spo2: int | None, every_seconds: float) -> bool:
        """Si se guarda esta lectura. `sending`: se cortó cuando aún enviaba."""
        worn = sending and self._seen is not None and now - self._seen <= GAP_SECONDS
        self._seen = now if sending else None
        dropped = spo2 is not None and self._spo2 is not None and spo2 <= self._spo2 - DROP
        if worn and not dropped and now - self._saved_at < every_seconds:
            return False
        self._saved_at, self._spo2 = now, spo2
        return True
