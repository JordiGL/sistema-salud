import { describe, it, expect, beforeEach, vi } from 'vitest';
import { enqueue, getPending, flushPending, PendingItem } from './offline-queue';

// localStorage y window mínimos para el entorno de Node.
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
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
    await expect(flushPending(async item => { sent.push(item); })).resolves.toBe(2);
    expect(sent).toHaveLength(2);
    expect(getPending()).toEqual([]);
  });

  it('se detiene en el primer fallo y conserva el resto', async () => {
    enqueue({ kind: 'metric', data: { pulse: 70 } });
    enqueue({ kind: 'metric', data: { pulse: 80 } });
    enqueue({ kind: 'metric', data: { pulse: 90 } });
    let calls = 0;
    const count = await flushPending(async () => {
      calls++;
      if (calls === 2) throw new Error('sin red');
    });
    expect(count).toBe(1);
    expect(getPending().map(i => (i.kind === 'metric' ? i.data.pulse : null))).toEqual([80, 90]);
  });
});
