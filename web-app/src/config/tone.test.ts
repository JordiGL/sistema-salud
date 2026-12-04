import { describe, expect, it } from 'vitest';
import { DEFAULT_TONE, toTone } from './tone';

describe('toTone', () => {
  it('respeta un tono conocido', () => {
    expect(toTone('green')).toBe('green');
  });

  it('usa el azulado si no hay valor o no se reconoce', () => {
    expect(toTone(undefined)).toBe(DEFAULT_TONE);
    expect(toTone('calido')).toBe(DEFAULT_TONE);
  });
});
