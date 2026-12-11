import { describe, it, expect, beforeEach, vi } from 'vitest';
import { clearCachedPages, clearSessionData } from './clear-session-data';
import { enqueue, getPending } from './offline-queue';

describe('datos de la sesión en el dispositivo', () => {
  const remove = vi.fn().mockResolvedValue(true);
  const cookies: string[] = [];

  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    cookies.length = 0;
    vi.stubGlobal('document', {
      set cookie(value: string) {
        cookies.push(value);
      },
    });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    vi.stubGlobal('caches', { keys: () => Promise.resolve(['vitalai-v1']), delete: remove });
    remove.mockClear();
    enqueue({ kind: 'metric', data: { pulse: 70 } });
  });

  it('al caducar la sesión borra las páginas pero conserva los registros pendientes', async () => {
    await clearCachedPages();
    expect(remove).toHaveBeenCalledWith('vitalai-v1');
    expect(getPending()).toHaveLength(1);
  });

  it('al cerrar sesión borra las dos cosas', async () => {
    await clearSessionData();
    expect(remove).toHaveBeenCalledWith('vitalai-v1');
    expect(getPending()).toEqual([]);
  });

  it('al cerrar sesión borra la cookie del último perfil abierto', async () => {
    await clearSessionData();
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^vitalai-profile=; .*max-age=0/);
  });
});
