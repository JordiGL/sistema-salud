import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Request } from 'express';
import { clientIp } from './client-ip.js';

const request = (forwarded?: string) =>
  ({
    ip: '10.0.0.1',
    headers: forwarded === undefined ? {} : { 'x-forwarded-for': forwarded },
  }) as unknown as Request;

describe('IP de quien llama', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('en Vercel, la de la cabecera: cada casa lleva su cuenta', () => {
    vi.stubEnv('VERCEL', '1');
    expect(clientIp(request('203.0.113.7'))).toBe('203.0.113.7');
    expect(clientIp(request('203.0.113.7, 10.1.1.1'))).toBe('203.0.113.7');
    expect(clientIp(request())).toBe('10.0.0.1');
  });

  it('fuera de Vercel no se hace caso a la cabecera', () => {
    vi.stubEnv('VERCEL', '');
    expect(clientIp(request('203.0.113.7'))).toBe('10.0.0.1');
  });
});
