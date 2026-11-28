import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit';

describe('createRateLimiter', () => {
  it('bloquea a partir del límite y vuelve a permitir tras la ventana', () => {
    const check = createRateLimiter(2, 60_000);
    expect(check('ip', 0).allowed).toBe(true);
    expect(check('ip', 1_000).allowed).toBe(true);
    expect(check('ip', 2_000)).toEqual({ allowed: false, retryAfter: 58 });
    expect(check('otra-ip', 2_000).allowed).toBe(true);
    expect(check('ip', 60_001).allowed).toBe(true);
  });
});
