import { describe, expect, it } from 'vitest';
import { DEFAULT_BACKGROUND, toBackground } from './background';

describe('toBackground', () => {
  it('respeta un fondo conocido', () => {
    expect(toBackground('sunset')).toBe('sunset');
  });

  it('usa el fondo por defecto si no hay valor o no se reconoce', () => {
    expect(toBackground(undefined)).toBe(DEFAULT_BACKGROUND);
    expect(toBackground('dots')).toBe(DEFAULT_BACKGROUND);
  });
});
