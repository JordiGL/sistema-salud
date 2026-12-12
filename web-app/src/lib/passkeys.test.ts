import { describe, expect, it } from 'vitest';
import { SYNCED_PASSKEY, deviceName, isPasskeyRemoved } from './passkeys';

describe('deviceName', () => {
  it.each([
    ['Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36', 'Android · Chrome'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile Safari/604.1', 'iPhone · Safari'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0', 'Windows · Edge'],
    ['algo raro', '?'],
  ])('%s', (userAgent, name) => {
    expect(deviceName(userAgent)).toBe(name);
  });
});

describe('isPasskeyRemoved', () => {
  it.each([
    ['sigue en la cuenta', 'a', ['a', 'b'], false],
    ['se ha quitado', 'a', ['b'], true],
    ['sincronizada y queda alguna', SYNCED_PASSKEY, ['b'], false],
    ['sincronizada y no queda ninguna', SYNCED_PASSKEY, [], true],
  ])('%s', (_name, mark, ids, removed) => {
    expect(isPasskeyRemoved(mark, ids.map((id) => ({ id })))).toBe(removed);
  });
});
