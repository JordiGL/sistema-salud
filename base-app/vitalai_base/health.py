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
GLUCOSE = "glucose"
THERMOMETER = "thermometer"

KINDS = {
    HEART: Kind("Banda", _uuid(0x180D), (_uuid(0x2A37),)),
    BLOOD_PRESSURE: Kind("Tensiómetro", _uuid(0x1810), (_uuid(0x2A35),)),
    # Medición suelta o, si no la tiene, la continua: empiezan igual.
    OXIMETER: Kind("Pulsioxímetro", _uuid(0x1822), (_uuid(0x2A5E), _uuid(0x2A5F))),
    SCALE: Kind("Báscula", _uuid(0x181D), (_uuid(0x2A9D),)),
    GLUCOSE: Kind("Glucómetro", _uuid(0x1808), (_uuid(0x2A18),)),
    THERMOMETER: Kind("Termómetro", _uuid(0x1809), (_uuid(0x2A1C),)),
}
BATTERY_LEVEL = _uuid(0x2A19)
#: Composición corporal: muchas básculas la dan junto al peso, en otro servicio.
BODY_COMPOSITION = _uuid(0x2A9C)
RECORD_ACCESS_CONTROL_POINT = _uuid(0x2A52)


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


def float32(data: bytes) -> float | None:
    """Número de 32 bits de IEEE 11073: 8 de exponente y 24 de mantisa. None: sin valor."""
    mantissa = int.from_bytes(data[:3], "little")
    exponent = data[3] - 256 if data[3] >= 128 else data[3]
    if mantissa in (0x7FFFFF, 0x800000, 0x800001, 0x7FFFFE, 0x800002):
        return None
    if mantissa >= 0x800000:
        mantissa -= 0x1000000
    return mantissa * math.pow(10, exponent)


def parse_body_composition(data: bytes) -> dict | None:
    """Body Composition Measurement (0x2A9C): grasa %, músculo, agua, metabolismo basal y peso.

    Cada báscula da lo que da: solo sale lo que el paquete trae. Va en `values`.
    """
    if len(data) < 4:
        return None
    flags = int.from_bytes(data[:2], "little")
    imperial = bool(flags & 0x0001)
    fat = int.from_bytes(data[2:4], "little")
    at = 4

    def take(bit: int, size: int = 2) -> int | None:
        nonlocal at
        if not flags & bit:
            return None
        if len(data) < at + size:
            return -1
        value = int.from_bytes(data[at:at + size], "little")
        at += size
        return value

    def mass(raw: int | None) -> float | None:
        # Kilos de 0,005 en 0,005, o libras de 0,01 en 0,01.
        if raw in (None, -1, 0, 0xFFFF):
            return None
        return raw * 0.01 * 0.45359237 if imperial else raw * 0.005

    take(0x0002, 7)  # fecha
    take(0x0004, 1)  # usuario
    kilojoules = take(0x0008)
    take(0x0010)  # músculo en %
    muscle = take(0x0020)
    take(0x0040)  # masa libre de grasa
    take(0x0080)  # masa magra blanda
    water = take(0x0100)
    take(0x0200)  # impedancia
    weight = take(0x0400)

    values: dict[str, float] = {}
    if fat not in (0, 0xFFFF) and 1 <= fat / 10 <= 80:
        values["bodyFat"] = round(fat / 10, 1)
    for key, raw in (("muscleMass", muscle), ("bodyWater", water)):
        kilos = mass(raw)
        if kilos is not None and 1 <= kilos <= 200:
            values[key] = round(kilos, 1)
    if kilojoules not in (None, -1, 0, 0xFFFF):
        kcal = round(kilojoules / 4.184)
        if 300 <= kcal <= 5000:
            values["basalMetabolism"] = kcal
    result: dict = {"values": values} if values else {}
    kilos = mass(weight)
    if kilos is not None and kilos <= 500:
        result["weight"] = round(kilos, 1)
    return result or None


def parse_glucose(data: bytes) -> dict | None:
    """Glucose Measurement (0x2A18): glucosa en mg/dL. Va en `values`, como las medidas nuevas."""
    if len(data) < 10:
        return None
    flags = data[0]
    at = 10 + (2 if flags & 0x01 else 0)  # tras la fecha y, si la lleva, el desfase
    if not flags & 0x02 or len(data) < at + 3:  # sin concentración: nada que guardar
        return None
    concentration = sfloat(data[at:at + 2])
    if concentration is None:
        return None
    # kg/L (×100 000) o mol/L (×18 016, a mg/dL).
    mg_dl = concentration * (18016 if flags & 0x04 else 100000)
    return {"values": {"glucose": round(mg_dl)}} if 10 <= mg_dl <= 1000 else None


def parse_temperature(data: bytes) -> dict | None:
    """Temperature Measurement (0x2A1C): temperatura en °C. Va en `values`."""
    if len(data) < 5:
        return None
    degrees = float32(data[1:5])
    if degrees is None:
        return None
    if data[0] & 0x01:  # en °F
        degrees = (degrees - 32) * 5 / 9
    return {"values": {"temperature": round(degrees, 1)}} if 30 <= degrees <= 45 else None


def has_timestamp(kind: str, data: bytes) -> bool:
    """Con fecha, dos paquetes iguales son la misma medición guardada en el aparato."""
    if kind == GLUCOSE:  # la fecha es obligatoria
        return True
    bit = 0x01 if kind == OXIMETER else 0x02
    return bool(data) and bool(data[0] & bit)


PARSERS = {BLOOD_PRESSURE: parse_blood_pressure, OXIMETER: parse_oximeter, SCALE: parse_weight,
           GLUCOSE: parse_glucose, THERMOMETER: parse_temperature}
