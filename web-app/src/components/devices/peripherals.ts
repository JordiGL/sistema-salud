import { Activity, Droplet, Gauge, HeartPulse, Scale, Thermometer, Bluetooth } from 'lucide-react';
import type { Peripheral, SeenDevice } from '@/lib/api';

export const PERIPHERAL_ICONS = { heart: HeartPulse, blood_pressure: Gauge, oximeter: Activity, scale: Scale, glucose: Droplet, thermometer: Thermometer, unknown: Bluetooth } as const;

/** Si un aparato visto es el añadido: la misma regla que la API (`isSame`) y la base. */
export function isSame({ address, name }: Pick<Peripheral, 'address' | 'name'>, seen: Pick<SeenDevice, 'address' | 'name'>) {
  const text = name.toLowerCase();
  const seenName = seen.name.toLowerCase();
  if (address) return seen.address === address || seenName === text;
  return seenName.includes(text) || seen.address.toLowerCase() === text;
}

