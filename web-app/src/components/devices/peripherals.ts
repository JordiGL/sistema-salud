import { Activity, Gauge, HeartPulse, Scale, Bluetooth } from 'lucide-react';
import type { Device, Peripheral, SeenDevice } from '@/lib/api';

export const PERIPHERAL_ICONS = { heart: HeartPulse, blood_pressure: Gauge, oximeter: Activity, scale: Scale, unknown: Bluetooth } as const;

/** Si un aparato visto es el añadido: la misma regla que la API (`isSame`) y la base. */
export function isSame({ address, name }: Pick<Peripheral, 'address' | 'name'>, seen: Pick<SeenDevice, 'address' | 'name'>) {
  const text = name.toLowerCase();
  const seenName = seen.name.toLowerCase();
  if (address) return seen.address === address || seenName === text;
  return seenName.includes(text) || seen.address.toLowerCase() === text;
}

/** Si la banda se elige sola: no se ha añadido ninguna (ni nada de tipo por detectar). */
export const bandIsAutomatic = (device: Device) => !device.peripherals.some((p) => p.type === 'heart' || p.type === null);
