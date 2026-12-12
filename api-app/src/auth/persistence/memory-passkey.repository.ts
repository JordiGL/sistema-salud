import type { NewPasskey } from './passkey.repository.js';

type StoredPasskey = NewPasskey & { createdAt: Date; lastUsedAt: Date | null };

/** Solo para tests: PasskeyRepository en memoria. */
export function memoryPasskeyRepository() {
  let stored: StoredPasskey[] = [];
  return {
    findByUser: (userId: string) =>
      Promise.resolve(stored.filter((p) => p.userId === userId)),
    findById: (id: string) =>
      Promise.resolve(stored.find((p) => p.id === id) ?? null),
    create: (data: NewPasskey) => {
      const passkey = { ...data, createdAt: new Date(), lastUsedAt: null };
      stored.push(passkey);
      return Promise.resolve(passkey);
    },
    markUsed: (id: string, counter: number, issuedAt: Date, now: Date) => {
      const passkey = stored.find((p) => p.id === id);
      if (!passkey || (passkey.lastUsedAt && passkey.lastUsedAt >= issuedAt)) {
        return Promise.resolve(false);
      }
      Object.assign(passkey, { counter, lastUsedAt: now });
      return Promise.resolve(true);
    },
    deleteAll: (userId: string) => {
      stored = stored.filter((p) => p.userId !== userId);
      return Promise.resolve();
    },
    countByUser: () => {
      const counts = new Map<string, number>();
      for (const p of stored) {
        counts.set(p.userId, (counts.get(p.userId) ?? 0) + 1);
      }
      return Promise.resolve(counts);
    },
    delete: (userId: string, id: string) => {
      const before = stored.length;
      stored = stored.filter((p) => p.id !== id || p.userId !== userId);
      return Promise.resolve(stored.length < before);
    },
  };
}
