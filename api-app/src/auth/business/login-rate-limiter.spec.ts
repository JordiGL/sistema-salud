import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { HttpException, HttpStatus } from '@nestjs/common';
import { LoginRateLimiter } from './login-rate-limiter.js';
import type { LoginAttemptRepository } from '../persistence/login-attempt.repository.js';

const status = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return (error as HttpException).getStatus();
  }
  return undefined;
};

/** Tabla de intentos en memoria, compartida por todas las "instancias" del test. */
function memoryAttempts() {
  const rows: { key: string; at: number }[] = [];
  return {
    countSince: (key: string, since: Date) =>
      Promise.resolve(
        rows.filter((r) => r.key === key && r.at >= since.getTime()).length,
      ),
    record: (key: string, now: Date, keepSince: Date) => {
      rows.push({ key, at: now.getTime() });
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i].key === key && rows[i].at < keepSince.getTime())
          rows.splice(i, 1);
      }
      return Promise.resolve();
    },
  };
}

describe('LoginRateLimiter', () => {
  let attempts: ReturnType<typeof memoryAttempts>;
  const guard = () =>
    new LoginRateLimiter(attempts as unknown as LoginAttemptRepository);

  beforeEach(() => {
    attempts = memoryAttempts();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('permite 10 intentos por minuto y corta el 11.º con 429', async () => {
    const g = guard();
    for (let i = 0; i < 10; i++)
      await expect(g.hit('1.1.1.1')).resolves.toBe(true);
    expect(await status(g.hit('1.1.1.1'))).toBe(HttpStatus.TOO_MANY_REQUESTS);
  });

  it('la cuenta es la misma en todas las instancias (va a la base de datos)', async () => {
    const a = guard();
    const b = guard();
    for (let i = 0; i < 5; i++) await a.hit('1.1.1.1');
    for (let i = 0; i < 5; i++) await b.hit('1.1.1.1');
    expect(await status(a.hit('1.1.1.1'))).toBe(429);
    expect(await status(b.hit('1.1.1.1'))).toBe(429);
  });

  it('cuenta cada IP por separado', async () => {
    const g = guard();
    for (let i = 0; i < 10; i++) await g.hit('1.1.1.1');
    await expect(g.hit('2.2.2.2')).resolves.toBe(true);
  });

  it('pasado el minuto vuelve a dejar entrar, y los rechazos no alargan el bloqueo', async () => {
    const g = guard();
    for (let i = 0; i < 10; i++) await g.hit('1.1.1.1');
    vi.setSystemTime(new Date('2026-12-01T12:00:50Z'));
    for (let i = 0; i < 5; i++) await status(g.hit('1.1.1.1'));
    vi.setSystemTime(new Date('2026-12-01T12:01:00.001Z'));
    await expect(g.hit('1.1.1.1')).resolves.toBe(true);
  });

  it('si la base de datos falla, cuenta en memoria y sigue frenando', async () => {
    const failing = {
      countSince: () => Promise.reject(new Error('relation does not exist')),
      record: vi.fn(),
    };
    const g = new LoginRateLimiter(
      failing as unknown as LoginAttemptRepository,
    );
    for (let i = 0; i < 10; i++)
      await expect(g.hit('1.1.1.1')).resolves.toBe(true);
    expect(await status(g.hit('1.1.1.1'))).toBe(429);
  });

  it('si no se puede guardar el intento, deja entrar igualmente', async () => {
    const g = new LoginRateLimiter({
      countSince: () => Promise.resolve(0),
      record: () => Promise.reject(new Error('sin conexión')),
    } as unknown as LoginAttemptRepository);
    await expect(g.hit('1.1.1.1')).resolves.toBe(true);
  });
});
