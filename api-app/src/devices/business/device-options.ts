import { BadRequestException } from '@nestjs/common';

/** Cómo vigila la base el pulso de un perfil (MEJORAS-11, punto 6). */
export interface DeviceOptions {
  /** Cada cuántos minutos guarda la base una medición en el historial. */
  historyMinutes: number;
  /** Minutos seguidos fuera de rango antes de avisar. */
  sustainedMinutes: number;
  /** Tiempo mínimo entre dos avisos de la misma medida. */
  alertPauseMinutes: number;
  /** Avisar al móvil si la base lleva más de un día sin conectarse. */
  offlineNotify: boolean;
}

export const DEFAULT_DEVICE_OPTIONS: DeviceOptions = {
  historyMinutes: 15,
  sustainedMinutes: 5,
  alertPauseMinutes: 120,
  offlineNotify: false,
};

export const DEVICE_OPTION_LIMITS = {
  historyMinutes: [5, 60],
  sustainedMinutes: [1, 30],
  alertPauseMinutes: [30, 720],
} as const;

/** Las cuatro opciones, enteras y dentro de sus límites; si no, 400. */
export function parseDeviceOptions(input: unknown): DeviceOptions {
  const data = (input ?? {}) as Record<string, unknown>;
  const minutes = (key: keyof typeof DEVICE_OPTION_LIMITS) => {
    const value = data[key];
    const [min, max] = DEVICE_OPTION_LIMITS[key];
    if (
      !Number.isInteger(value) ||
      Number(value) < min ||
      Number(value) > max
    ) {
      throw new BadRequestException(`INVALID_DEVICE_OPTION: ${key}`);
    }
    return Number(value);
  };
  if (typeof data.offlineNotify !== 'boolean') {
    throw new BadRequestException('INVALID_DEVICE_OPTION: offlineNotify');
  }
  return {
    historyMinutes: minutes('historyMinutes'),
    sustainedMinutes: minutes('sustainedMinutes'),
    alertPauseMinutes: minutes('alertPauseMinutes'),
    offlineNotify: data.offlineNotify,
  };
}
