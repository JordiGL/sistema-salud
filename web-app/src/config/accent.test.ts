import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCENT, toAccent } from './accent';

describe('toAccent', () => {
  it('respeta un color conocido', () => {
    expect(toAccent('violet')).toBe('violet');
  });

  it('usa el azul si no hay valor o no se reconoce', () => {
    expect(toAccent(undefined)).toBe(DEFAULT_ACCENT);
    expect(toAccent('amarillo')).toBe(DEFAULT_ACCENT);
  });
});
