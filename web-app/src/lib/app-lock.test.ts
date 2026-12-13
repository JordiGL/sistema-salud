// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRevoked, markHidden, markRevoked, markUnlocked, setLockSetting, shouldLock, shouldLockNow } from './app-lock';
import { LOCK_SCRIPT } from './app-lock-script';
import { forgetPasskey, getDevicePasskey, hasDevicePasskey, setDevicePasskey } from './passkeys';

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
    ['huella quitada desde otro dispositivo', { hasPasskey: false, setting: 'off', revoked: true }, true],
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
    delete document.documentElement.dataset.user;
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
    document.documentElement.dataset.user = 'ana';
    check(false);
    setDevicePasskey('ana', 'abc');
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

  it('con la huella quitada sigue bloqueada, aunque ya no tenga marca, hasta el login', () => {
    const check = (expected: boolean) => {
      expect(shouldLockNow()).toBe(expected);
      expect(run()).toBe(expected);
    };
    document.documentElement.dataset.user = 'ana';
    setDevicePasskey('ana', 'abc');
    markUnlocked();
    markRevoked('ana');
    expect(getDevicePasskey('ana')).toBeNull();
    check(true);
    document.documentElement.dataset.user = 'luis';
    check(false);
    document.documentElement.dataset.user = 'ana';
    clearRevoked();
    check(false);
  });

  it('en un dispositivo compartido solo bloquea a la cuenta que la tiene activada', () => {
    setDevicePasskey('ana', 'abc');
    for (const [user, expected] of [['ana', true], ['luis', false], [undefined, false]] as const) {
      if (user) document.documentElement.dataset.user = user;
      else delete document.documentElement.dataset.user;
      expect(shouldLockNow()).toBe(expected);
      expect(run()).toBe(expected);
    }
  });

  it('la marca antigua (sin cuenta) pasa a la primera cuenta que la usa', () => {
    localStorage.setItem('vital:passkey', 'abc');
    document.documentElement.dataset.user = 'ana';
    expect(run()).toBe(true);
    expect(getDevicePasskey('ana')).toBe('abc');
    expect(getDevicePasskey('luis')).toBeNull();
  });

  it('una huella rechazada deja de ofrecerse, sin tocar las de otras cuentas', () => {
    setDevicePasskey('ana', 'abc');
    setDevicePasskey('luis', 'xyz');
    forgetPasskey('abc');
    expect(getDevicePasskey('ana')).toBeNull();
    expect(getDevicePasskey('luis')).toBe('xyz');
    forgetPasskey('xyz');
    expect(hasDevicePasskey()).toBe(false);
  });
});
