/** Lectura del pulso según el estándar Bluetooth (servicio 0x180D, característica 0x2A37). */

export interface HeartRateReading {
  bpm: number;
  /** Si toca la piel; null si el aparato no lo indica. */
  contact: boolean | null;
}

/**
 * Primer byte: bit 0, el pulso ocupa 16 bits (si no, 8); bit 2, el aparato detecta el
 * contacto; bit 1, hay contacto. Después va el pulso. null si el dato está incompleto.
 */
export function parseHeartRate(data: DataView): HeartRateReading | null {
  if (data.byteLength < 2) return null;
  const flags = data.getUint8(0);
  const wide = (flags & 0x01) !== 0;
  if (wide && data.byteLength < 3) return null;
  return {
    bpm: wide ? data.getUint16(1, true) : data.getUint8(1),
    contact: flags & 0x04 ? (flags & 0x02) !== 0 : null,
  };
}

/** Lectura que se puede usar: con contacto (o sin saberlo) y dentro de lo que admite la app. */
export const isUsable = ({ bpm, contact }: HeartRateReading) => contact !== false && bpm > 0 && bpm <= 250;

/** Valor central: resiste los picos sueltos mejor que la media. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
}
