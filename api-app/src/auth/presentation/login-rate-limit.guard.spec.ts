import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  HttpException,
  HttpStatus,
  type ExecutionContext,
} from '@nestjs/common';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';

const from = (ip: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ ip }) }),
  }) as unknown as ExecutionContext;

const status = (fn: () => unknown): number | undefined => {
  try {
    fn();
  } catch (error) {
    return (error as HttpException).getStatus();
  }
  return undefined;
};

describe('LoginRateLimitGuard', () => {
  afterEach(() => vi.useRealTimers());

  it('permite 10 intentos por minuto y corta el 11.º con 429', () => {
    const guard = new LoginRateLimitGuard();
    for (let i = 0; i < 10; i++)
      expect(guard.canActivate(from('1.1.1.1'))).toBe(true);
    expect(status(() => guard.canActivate(from('1.1.1.1')))).toBe(
      HttpStatus.TOO_MANY_REQUESTS,
    );
  });

  it('cuenta cada IP por separado', () => {
    const guard = new LoginRateLimitGuard();
    for (let i = 0; i < 10; i++) guard.canActivate(from('1.1.1.1'));
    expect(guard.canActivate(from('2.2.2.2'))).toBe(true);
  });

  it('pasado el minuto vuelve a dejar entrar', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
    const guard = new LoginRateLimitGuard();
    for (let i = 0; i < 10; i++) guard.canActivate(from('1.1.1.1'));
    expect(status(() => guard.canActivate(from('1.1.1.1')))).toBe(429);

    vi.setSystemTime(new Date('2026-12-01T12:01:00.001Z'));
    expect(guard.canActivate(from('1.1.1.1'))).toBe(true);
  });

  it('los intentos rechazados no alargan el bloqueo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
    const guard = new LoginRateLimitGuard();
    for (let i = 0; i < 10; i++) guard.canActivate(from('1.1.1.1'));
    // Sigue intentándolo durante el bloqueo.
    vi.setSystemTime(new Date('2026-12-01T12:00:50Z'));
    for (let i = 0; i < 5; i++)
      status(() => guard.canActivate(from('1.1.1.1')));
    // Al minuto de los primeros intentos ya puede volver.
    vi.setSystemTime(new Date('2026-12-01T12:01:00.001Z'));
    expect(guard.canActivate(from('1.1.1.1'))).toBe(true);
  });
});
