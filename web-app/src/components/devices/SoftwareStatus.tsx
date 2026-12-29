'use client';

import { useTranslations } from 'next-intl';
import { Cpu, Microchip, Router, Smartphone } from 'lucide-react';
import type { Device } from '@/lib/api';

/** Qué es cada base. «unknown»: aún no lo ha dicho. */
export const BASE_ICONS = { raspberry: Cpu, esp32: Microchip, phone: Smartphone, unknown: Router } as const;

export function baseKind({ software }: Device): keyof typeof BASE_ICONS {
  if (!software) return 'unknown';
  if (software.platform === 'android') return 'phone';
  return software.platform ?? 'raspberry';
}

/**
 * Lo que se sabe del programa de una base, en una frase: la orden pedida que aún no ha atendido,
 * si falló la última, o qué versión lleva. Sin nada que decir (una base antigua), nada.
 */
export function useSoftwareText() {
  const t = useTranslations('Devices.software');
  return (device: Device): { text: string; problem: boolean } | null => {
    const { software, command } = device;
    if (command) return { text: t(command.kind === 'update' ? 'pendingUpdate' : 'pendingRestart'), problem: false };
    const last = software?.last;
    if (last && !last.ok) {
      return { text: last.message ? t('failedUpdate', { message: last.message }) : t('failedUpdateNoMessage'), problem: true };
    }
    if (!software?.version) return null;
    const version = t('version', { version: software.version });
    // En un móvil la versión nueva la avisa la propia app.
    if (software.platform === 'android') return { text: version, problem: false };
    // Una ESP32 no dice si ha podido mirar si hay otra: «Al día» sería suponerlo.
    if (software.platform === 'esp32' && !software.available) return { text: version, problem: false };
    return { text: software.available ? `${version} · ${t('newer', { version: software.available })}` : `${version} · ${t('upToDate')}`, problem: false };
  };
}

/** Cómo salió la última orden que atendió la base, con su versión. */
export function useLastOrderText() {
  const t = useTranslations('Devices.software');
  return (device: Device): string | null => {
    const last = device.software?.last;
    if (!last?.ok) return null;
    if (last.kind === 'restart') return t('doneRestart');
    return last.version ? t('doneUpdate', { version: last.version }) : t('doneUpdateNoVersion');
  };
}
