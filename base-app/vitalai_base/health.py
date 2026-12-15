"""Los aparatos que sabe leer la base y sus formatos Bluetooth estándar (MEJORAS-22, punto 5).

Sin probar con aparatos reales (salvo la banda): escrito según la especificación de cada
servicio y probado con datos de ejemplo.
"""

import math
from dataclasses import dataclass


def _uuid(short: int) -> str:
    return f"0000{short:04x}-0000-1000-8000-00805f9b34fb"


@dataclass(frozen=True)
class Kind:
    name: str
    service: str
    #: Se usa la primera que tenga el aparato.
    characteristics: tuple[str, ...]


HEART = "heart"
BLOOD_PRESSURE = "blood_pressure"
OXIMETER = "oximeter"
SCALE = "scale"

KINDS = {
    HEART: Kind("Banda", _uuid(0x180D), (_uuid(0x2A37),)),
    BLOOD_PRESSURE: Kind("Tensiómetro", _uuid(0x1810), (_uuid(0x2A35),)),
    # Medición suelta o, si no la tiene, la continua: empiezan igual.
    OXIMETER: Kind("Pulsioxímetro", _uuid(0x1822), (_uuid(0x2A5E), _uuid(0x2A5F))),
    SCALE: Kind("Báscula", _uuid(0x181D), (_uuid(0x2A9D),)),
}
BATTERY_LEVEL = _uuid(0x2A19)


def kind_of(service_uuids) -> str | None:
    return next((key for key, kind in KINDS.items() if kind.service in service_uuids), None)


def sfloat(data: bytes) -> float | None:
    """Número de 16 bits de IEEE 11073: 4 de exponente y 12 de mantisa. None: sin valor."""
    raw = int.from_bytes(data[:2], "little")
    mantissa, exponent = raw & 0x0FFF, raw >> 12
    if mantissa in (0x07FE, 0x07FF, 0x0800, 0x0801, 0x0802):
        return None
    if mantissa >= 0x0800:
        mantissa -= 0x1000
    if exponent >= 8:
        exponent -= 16
    return mantissa * math.pow(10, exponent)


def _pulse(value: float | None) -> dict:
    return {"pulse": round(value)} if value is not None and 0 < value <= 250 else {}


def parse_blood_pressure(data: bytes) -> dict | None:
    """Blood Pressure Measurement (0x2A35): sistólica, diastólica, media y, quizá, pulso."""
    if len(data) < 7:
        return None
    flags = data[0]
    systolic, diastolic = sfloat(data[1:3]), sfloat(data[3:5])
    if systolic is None or diastolic is None:
        return None
    if flags & 0x01:  # en kPa
        systolic, diastolic = systolic * 7.50062, diastolic * 7.50062
    if not 0 < diastolic <= systolic < 400:
        return None
    values = {"bloodPressure": f"{round(systolic)}/{round(diastolic)}"}
    at = 7 + (7 if flags & 0x02 else 0)  # tras la fecha, si la lleva
    if flags & 0x04 and len(data) >= at + 2:
        values |= _pulse(sfloat(data[at:at + 2]))
    return values


def parse_oximeter(data: bytes) -> dict | None:
    """PLX (0x2A5E y 0x2A5F): oxígeno y pulso."""
    if len(data) < 5:
        return None
    spo2 = sfloat(data[1:3])
    if spo2 is None or not 0 < spo2 <= 100:
        return None
    return {"spo2": round(spo2)} | _pulse(sfloat(data[3:5]))


def parse_weight(data: bytes) -> dict | None:
    """Weight Measurement (0x2A9D). 0xFFFF: la pesada ha fallado."""
    if len(data) < 3:
        return None
    raw = int.from_bytes(data[1:3], "little")
    if raw in (0, 0xFFFF):
        return None
    # Libras de 0,01 en 0,01, o kilos de 0,005 en 0,005.
    kilos = raw * 0.01 * 0.45359237 if data[0] & 0x01 else raw * 0.005
    return {"weight": round(kilos, 1)} if kilos <= 500 else None


def has_timestamp(kind: str, data: bytes) -> bool:
    """Con fecha, dos paquetes iguales son la misma medición guardada en el aparato."""
    bit = 0x01 if kind == OXIMETER else 0x02
    return bool(data) and bool(data[0] & bit)


PARSERS = {BLOOD_PRESSURE: parse_blood_pressure, OXIMETER: parse_oximeter, SCALE: parse_weight}
