import { describe, expect, it } from 'vitest';
import { toThemePreference } from './theme';

describe('toThemePreference', () => {
  it('respeta el tema elegido', () => {
    expect(toThemePreference('dark')).toBe('dark');
    expect(toThemePreference('light')).toBe('light');
  });

  it('es automático si no se ha elegido ninguno', () => {
    expect(toThemePreference(undefined)).toBe('system');
    expect(toThemePreference('azul')).toBe('system');
  });
});
