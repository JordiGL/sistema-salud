"""Lectura de Heart Rate Measurement (0x2A37). Igual que web-app/src/lib/bluetooth/heart-rate.ts."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Reading:
    bpm: int
    #: False: el aparato dice que no toca la piel. None: no informa del contacto.
    contact: bool | None


def parse(data: bytes) -> Reading | None:
    if len(data) < 2:
        return None
    flags = data[0]
    wide = bool(flags & 0x01)
    if wide and len(data) < 3:
        return None
    bpm = int.from_bytes(data[1:3], "little") if wide else data[1]
    contact = bool(flags & 0x02) if flags & 0x04 else None
    return Reading(bpm, contact)


def is_usable(reading: Reading) -> bool:
    return reading.contact is not False and 0 < reading.bpm <= 250
