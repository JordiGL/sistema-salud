import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  ServiceUnavailableException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { CronSecretGuard } from './cron-secret.guard.js';

const context = (authorization?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization } }),
    }),
  }) as unknown as ExecutionContext;

describe('CronSecretGuard', () => {
  const guard = new CronSecretGuard();
  afterEach(() => vi.unstubAllEnvs());

  it('deja pasar con la clave correcta', () => {
    vi.stubEnv('CRON_SECRET', 'clave-larga');
    expect(guard.canActivate(context('Bearer clave-larga'))).toBe(true);
  });

  it.each([undefined, 'Bearer otra', 'clave-larga', 'Bearer '])(
    'rechaza %s',
    (header) => {
      vi.stubEnv('CRON_SECRET', 'clave-larga');
      expect(() => guard.canActivate(context(header))).toThrow(
        UnauthorizedException,
      );
    },
  );

  it('sin CRON_SECRET la ruta está desactivada', () => {
    vi.stubEnv('CRON_SECRET', '');
    expect(() => guard.canActivate(context('Bearer '))).toThrow(
      ServiceUnavailableException,
    );
  });
});
