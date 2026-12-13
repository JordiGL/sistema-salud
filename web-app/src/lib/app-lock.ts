'use client';

// Bloqueo al abrir la app (MEJORAS-16, punto 3). Es de cada dispositivo y solo existe donde se
// ha activado la huella. Es una pantalla que tapa los datos, no un cifrado.
import { getDevicePasskey, setDevicePasskey } from './passkeys';
import { HIDDEN_AT_KEY, LOCK_KEY, REVOKED_KEY, UNLOCKED_KEY } from './app-lock-script';

/** 'off', o minutos en segundo plano antes de volver a pedir la huella. */
export const LOCK_SETTINGS = ['off', '0', '1', '5'] as const;
export type LockSetting = (typeof LOCK_SETTINGS)[number];
export const DEFAULT_LOCK: LockSetting = '1';

export function getLockSetting(): LockSetting {
  try {
    const value = localStorage.getItem(LOCK_KEY) as LockSetting;
    return LOCK_SETTINGS.includes(value) ? value : DEFAULT_LOCK;
  } catch {
    return DEFAULT_LOCK;
  }
}

export function setLockSetting(value: LockSetting) {
  try {
    localStorage.setItem(LOCK_KEY, value);
  } catch {
    // Sin almacenamiento: se queda el de por defecto.
  }
}

export function shouldLock(state: {
  hasPasskey: boolean;
  /** La huella de esta cuenta se quitó desde otro dispositivo: bloqueada hasta el login. */
  revoked?: boolean;
  setting: LockSetting;
  unlocked: boolean;
  hiddenAt: number | null;
  now: number;
}): boolean {
  const { hasPasskey, revoked, setting, unlocked, hiddenAt, now } = state;
  if (revoked) return true;
  if (!hasPasskey || setting === 'off') return false;
  if (!unlocked) return true;
  return hiddenAt !== null && now - hiddenAt >= Number(setting) * 60_000;
}

/** La cuenta con la sesión abierta (la pone el servidor en `<html data-user>`). */
export const currentUser = () => document.documentElement.dataset.user ?? null;

export function shouldLockNow(): boolean {
  try {
    const userId = currentUser();
    const hiddenAt = sessionStorage.getItem(HIDDEN_AT_KEY);
    return shouldLock({
      hasPasskey: userId !== null && getDevicePasskey(userId) !== null,
      revoked: userId !== null && isRevoked(userId),
      setting: getLockSetting(),
      unlocked: sessionStorage.getItem(UNLOCKED_KEY) === '1',
      hiddenAt: hiddenAt === null ? null : Number(hiddenAt),
      now: Date.now(),
    });
  } catch {
    // Sin almacenamiento no hay forma de recordar nada: no se bloquea.
    return false;
  }
}

export function isRevoked(userId: string): boolean {
  try {
    return localStorage.getItem(REVOKED_KEY) === userId;
  } catch {
    return false;
  }
}

/** Se apunta antes de cerrar la sesión: si algo interrumpe el salto al login, sigue bloqueada. */
export function markRevoked(userId: string) {
  try {
    localStorage.setItem(REVOKED_KEY, userId);
  } catch {}
  setDevicePasskey(userId, null);
}

/** En el login: ya no hay sesión, así que la marca ha cumplido. */
export function clearRevoked() {
  try {
    localStorage.removeItem(REVOKED_KEY);
  } catch {}
}

/** Se acaba de entrar o desbloquear en esta pestaña. */
export function markUnlocked() {
  try {
    sessionStorage.setItem(UNLOCKED_KEY, '1');
    sessionStorage.removeItem(HIDDEN_AT_KEY);
  } catch {}
}

export function markHidden(now = Date.now()) {
  try {
    sessionStorage.setItem(HIDDEN_AT_KEY, String(now));
  } catch {}
}

// El estado «bloqueada» es el atributo data-locked de <html>: lo pone también el script que
// corre antes de pintar, así los datos no llegan a verse.
const listeners = new Set<() => void>();

export const isLocked = () => document.documentElement.dataset.locked === '1';

export function setLocked(locked: boolean) {
  if (locked) document.documentElement.dataset.locked = '1';
  else delete document.documentElement.dataset.locked;
  listeners.forEach((listener) => listener());
}

export function subscribeLock(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
