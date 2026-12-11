import { describe, expect, it } from 'vitest';
import { getTokenExpiry, getTokenSubject, isTokenValid, shouldRenewToken } from './session-token';

const token = (payload: object) => `x.${btoa(JSON.stringify(payload))}.y`;
const DAY = 86_400;

describe('session-token', () => {
  const t = token({ iat: 1_000, exp: 1_000 + DAY });

  it('lee la caducidad', () => {
    expect(getTokenExpiry(t)).toBe(1_000 + DAY);
    expect(getTokenExpiry('basura')).toBeNull();
  });

  it('lee la cuenta (sub)', () => {
    expect(getTokenSubject(token({ sub: 'u1' }))).toBe('u1');
    expect(getTokenSubject(token({ sub: 5 }))).toBeNull();
    expect(getTokenSubject('basura')).toBeNull();
  });

  it('valida según la caducidad', () => {
    expect(isTokenValid(t)).toBe(false);
    expect(isTokenValid(token({ exp: Date.now() / 1000 + 60 }))).toBe(true);
    expect(isTokenValid(undefined)).toBe(false);
  });

  it('renueva solo pasada la mitad de la duración y antes de caducar', () => {
    expect(shouldRenewToken(t, (1_000 + DAY / 4) * 1000)).toBe(false);
    expect(shouldRenewToken(t, (1_000 + DAY / 2) * 1000)).toBe(true);
    expect(shouldRenewToken(t, (1_000 + DAY + 1) * 1000)).toBe(false);
    expect(shouldRenewToken(token({ exp: 2_000 }), 1_500_000)).toBe(false);
  });
});
