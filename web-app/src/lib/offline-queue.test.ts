import { describe, it, expect, beforeEach, vi } from 'vitest';
import { clearPending, describeItem, enqueue, getPending, flushPending, PendingItem } from './offline-queue';
import { ApiError } from './api';

// localStorage y window mínimos para el entorno de Node.
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  vi.stubGlobal('window', { dispatchEvent: () => true });
});

describe('cola sin conexión', () => {
  it('guarda los elementos en orden', () => {
    enqueue({ kind: 'metric', data: { pulse: 70 } });
    enqueue({ kind: 'event', data: { type: 'OTHER' } });
    const items = getPending();
    expect(items.map(i => i.kind)).toEqual(['metric', 'event']);
    expect(new Set(items.map(i => i.id)).size).toBe(2);
  });

  it('envía todo y vacía la cola', async () => {
    enqueue({ kind: 'metric', data: { pulse: 70 } });
    enqueue({ kind: 'metric', data: { pulse: 80 } });
    const sent: PendingItem[] = [];
    await expect(flushPending(async item => { sent.push(item); })).resolves.toEqual({ sent: 2, rejected: [] });
    expect(sent).toHaveLength(2);
    expect(getPending()).toEqual([]);
  });

  it('se detiene en el primer fallo y conserva el resto', async () => {
    enqueue({ kind: 'metric', data: { pulse: 70 } });
    enqueue({ kind: 'metric', data: { pulse: 80 } });
    enqueue({ kind: 'metric', data: { pulse: 90 } });
    let calls = 0;
    const { sent: count } = await flushPending(async () => {
      calls++;
      if (calls === 2) throw new Error('sin red');
    });
    expect(count).toBe(1);
    expect(getPending().map(i => (i.kind === 'metric' ? i.data.pulse : null))).toEqual([80, 90]);
  });

  it('aparta lo que la API rechaza (400), lo conserva y sigue con el resto', async () => {
    enqueue({ kind: 'metric', data: { notes: 'solo notas' } });
    enqueue({ kind: 'metric', data: { pulse: 80 } });
    const result = await flushPending(async item => {
      if (item.kind === 'metric' && !item.data.pulse) throw new ApiError('no válido', 400);
    });
    expect(result.sent).toBe(1);
    expect(result.rejected).toHaveLength(1);
    expect(getPending()).toEqual([]);
    expect(localStorage.getItem('rejected_entries')).toContain('solo notas');
    clearPending();
    expect(localStorage.getItem('rejected_entries')).toBeNull();
  });

  it('con sesión caducada o error del servidor no aparta nada', async () => {
    enqueue({ kind: 'metric', data: { pulse: 70 } });
    for (const status of [0, 401, 404, 429, 500]) {
      await flushPending(async () => { throw new ApiError('fallo', status); });
      expect(getPending()).toHaveLength(1);
    }
  });

  it('describe un registro con su fecha en hora de Madrid y sus valores', () => {
    const text = describeItem({
      id: '1',
      kind: 'metric',
      data: { createdAt: '2026-12-01T19:30:00.000Z', bloodPressure: '120/80', pulse: 70, weight: 65 },
    });
    expect(text).toContain('20:30');
    expect(text).toContain('TA 120/80 · FC 70 · 65 kg');
  });
});
