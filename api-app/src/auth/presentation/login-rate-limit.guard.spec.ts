import { describe, it, expect, vi } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';
import type { LoginRateLimiter } from '../business/login-rate-limiter.js';

const from = (ip?: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ ip }) }),
  }) as unknown as ExecutionContext;

describe('LoginRateLimitGuard', () => {
  it('cuenta el intento con la IP de la petición', async () => {
    const hit = vi.fn().mockResolvedValue(true);
    const guard = new LoginRateLimitGuard({
      hit,
    } as unknown as LoginRateLimiter);
    await expect(guard.canActivate(from('1.1.1.1'))).resolves.toBe(true);
    await guard.canActivate(from(undefined));
    expect(hit.mock.calls).toEqual([['1.1.1.1'], ['desconocida']]);
  });
});
