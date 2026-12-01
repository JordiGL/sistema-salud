import { describe, it, expect, vi, afterEach } from 'vitest';
import type { ExecutionContext } from '@nestjs/common';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';
import type { LoginRateLimiter } from '../business/login-rate-limiter.js';

const from = (ip?: string, headers: Record<string, string> = {}) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ ip, headers }) }),
  }) as unknown as ExecutionContext;

async function keyUsed(context: ExecutionContext) {
  const hit = vi.fn().mockResolvedValue(true);
  const guard = new LoginRateLimitGuard({ hit } as unknown as LoginRateLimiter);
  await expect(guard.canActivate(context)).resolves.toBe(true);
  return (hit.mock.calls[0] as string[])[0];
}

describe('LoginRateLimitGuard', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('cuenta el intento con la IP de la petición', async () => {
    expect(await keyUsed(from('1.1.1.1'))).toBe('1.1.1.1');
    expect(await keyUsed(from(undefined))).toBe('desconocida');
  });

  it('con la clave correcta usa la IP del usuario que envía la web', async () => {
    vi.stubEnv('CLIENT_IP_SECRET', 'clave');
    const context = from('10.0.0.1', {
      'x-client-ip': '8.8.8.8',
      'x-client-ip-secret': 'clave',
    });
    expect(await keyUsed(context)).toBe('8.8.8.8');
  });

  it('con una clave incorrecta o ausente ignora la IP enviada', async () => {
    vi.stubEnv('CLIENT_IP_SECRET', 'clave');
    const wrong = from('10.0.0.1', {
      'x-client-ip': '8.8.8.8',
      'x-client-ip-secret': 'otra',
    });
    expect(await keyUsed(wrong)).toBe('10.0.0.1');
    expect(await keyUsed(from('10.0.0.1', { 'x-client-ip': '8.8.8.8' }))).toBe(
      '10.0.0.1',
    );
  });

  it('sin CLIENT_IP_SECRET configurada no se hace caso a la cabecera', async () => {
    vi.stubEnv('CLIENT_IP_SECRET', '');
    const context = from('10.0.0.1', {
      'x-client-ip': '8.8.8.8',
      'x-client-ip-secret': '',
    });
    expect(await keyUsed(context)).toBe('10.0.0.1');
  });
});
