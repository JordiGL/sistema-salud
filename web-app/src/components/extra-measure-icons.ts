import { Droplet, Dumbbell, Flame, Percent, Scale, Thermometer, Waves, type LucideIcon } from 'lucide-react';
import type { ExtraMeasure } from '@/lib/extra-measures';

/** Icono de cada medida de serie nueva. */
export const EXTRA_ICONS: Record<ExtraMeasure, LucideIcon> = {
  glucose: Droplet,
  hba1c: Percent,
  temperature: Thermometer,
  bodyFat: Scale,
  muscleMass: Dumbbell,
  bodyWater: Waves,
  basalMetabolism: Flame,
};
