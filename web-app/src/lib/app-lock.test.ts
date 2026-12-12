// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markHidden, markUnlocked, setLockSetting, shouldLock, shouldLockNow } from './app-lock';
import { LOCK_SCRIPT } from './app-lock-script';
import { setDevicePasskey } from './passkeys';

const base = { hasPasskey: true, setting: '1', unlocked: true, hiddenAt: null, now: 1_000_000 } as const;

describe('shouldLock', () => {
  it.each([
    ['sin huella en el dispositivo', { hasPasskey: false, unlocked: false }, false],
    ['desactivado', { setting: 'off', unlocked: false }, false],
    ['al abrir', { unlocked: false }, true],
    ['sin haber salido', {}, false],
    ['al volver enseguida', { hiddenAt: 1_000_000 - 30_000 }, false],
    ['al volver pasado el tiempo', { hiddenAt: 1_000_000 - 60_000 }, true],
    ['«al instante»', { setting: '0', hiddenAt: 1_000_000 }, true],
  ] as const)('%s', (_name, changes, expected) => {
    expect(shouldLock({ ...base, ...changes })).toBe(expected);
  });
});

/** El entorno de test no trae almacenamiento del navegador. */
const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    clear: () => data.clear(),
  };
};

describe('script de antes de pintar', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.locked;
  });

  const run = () => {
    delete document.documentElement.dataset.locked;
    new Function(LOCK_SCRIPT)();
    return document.documentElement.dataset.locked === '1';
  };

  it('decide lo mismo que la app', () => {
    const check = (expected: boolean) => {
      expect(shouldLockNow()).toBe(expected);
      expect(run()).toBe(expected);
    };
    check(false);
    setDevicePasskey('abc');
    check(true);
    markUnlocked();
    check(false);
    markHidden(Date.now() - 2 * 60_000);
    check(true);
    setLockSetting('5');
    check(false);
    setLockSetting('off');
    sessionStorage.clear();
    check(false);
  });
});
