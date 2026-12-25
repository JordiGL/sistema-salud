'use client';

import { useTranslations } from 'next-intl';
import type { Device } from '@/lib/api';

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
