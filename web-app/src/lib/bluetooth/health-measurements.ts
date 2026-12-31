// Tensión (0x2A35), oxígeno (0x2A5E), glucosa (0x2A18) y temperatura (0x2A1C) de los aparatos Bluetooth estándar. Copia en TypeScript
// de base-app/vitalai_base/health.py; sin probar con aparatos reales, solo con datos de ejemplo.

/** Número de 16 bits de IEEE 11073: 4 de exponente y 12 de mantisa. null: sin valor. */
export function sfloat(data: DataView, offset: number): number | null {
  const raw = data.getUint16(offset, true);
  let mantissa = raw & 0x0fff;
  let exponent = raw >> 12;
  if ([0x07fe, 0x07ff, 0x0800, 0x0801, 0x0802].includes(mantissa)) return null;
  if (mantissa >= 0x0800) mantissa -= 0x1000;
  if (exponent >= 8) exponent -= 16;
  return mantissa * Math.pow(10, exponent);
}

/** Número de 32 bits de IEEE 11073: 8 de exponente y 24 de mantisa. null: sin valor. */
export function float32(data: DataView, offset: number): number | null {
  let mantissa = data.getUint8(offset) | (data.getUint8(offset + 1) << 8) | (data.getUint8(offset + 2) << 16);
  const exponent = data.getInt8(offset + 3);
  if ([0x7fffff, 0x800000, 0x800001, 0x7ffffe, 0x800002].includes(mantissa)) return null;
  if (mantissa >= 0x800000) mantissa -= 0x1000000;
  return mantissa * Math.pow(10, exponent);
}

/** Glucose Measurement: glucosa en mg/dL (entera), o null si no trae concentración o no es creíble. */
export function parseGlucose(data: DataView): number | null {
  if (data.byteLength < 10) return null;
  const flags = data.getUint8(0);
  const at = 10 + (flags & 0x01 ? 2 : 0); // tras la fecha y, si la lleva, el desfase
  if (!(flags & 0x02) || data.byteLength < at + 3) return null;
  const concentration = sfloat(data, at);
  if (concentration === null) return null;
  // kg/L (×100 000) o mol/L (×18 016, a mg/dL).
  const mgDl = concentration * (flags & 0x04 ? 18016 : 100000);
  return mgDl >= 10 && mgDl <= 1000 ? Math.round(mgDl) : null;
}

/** Temperature Measurement: temperatura en °C con un decimal, o null. */
export function parseTemperature(data: DataView): number | null {
  if (data.byteLength < 5) return null;
  let degrees = float32(data, 1);
  if (degrees === null) return null;
  if (data.getUint8(0) & 0x01) degrees = ((degrees - 32) * 5) / 9; // en °F
  return degrees >= 30 && degrees <= 45 ? Math.round(degrees * 10) / 10 : null;
}

const pulseOf = (value: number | null) => (value !== null && value > 0 && value <= 250 ? { pulse: Math.round(value) } : {});

/** Blood Pressure Measurement: «sistólica/diastólica» en mmHg y, si lo trae, el pulso. */
export function parseBloodPressure(data: DataView): { bloodPressure: string; pulse?: number } | null {
  if (data.byteLength < 7) return null;
  const flags = data.getUint8(0);
  let systolic = sfloat(data, 1);
  let diastolic = sfloat(data, 3);
  if (systolic === null || diastolic === null) return null;
  if (flags & 0x01) [systolic, diastolic] = [systolic * 7.50062, diastolic * 7.50062]; // en kPa
  if (!(diastolic > 0 && diastolic <= systolic && systolic < 400)) return null;
  const at = 7 + (flags & 0x02 ? 7 : 0); // tras la fecha, si la lleva
  const pulse = flags & 0x04 && data.byteLength >= at + 2 ? sfloat(data, at) : null;
  return { bloodPressure: `${Math.round(systolic)}/${Math.round(diastolic)}`, ...pulseOf(pulse) };
}

/** PLX (medición suelta o continua, empiezan igual): oxígeno en % y pulso. */
export function parseOximeter(data: DataView): { spo2: number; pulse?: number } | null {
  if (data.byteLength < 5) return null;
  const spo2 = sfloat(data, 1);
  if (spo2 === null || !(spo2 > 0 && spo2 <= 100)) return null;
  return { spo2: Math.round(spo2), ...pulseOf(sfloat(data, 3)) };
}
