import { describe, expect, it } from 'vitest';
import { localizedPath } from './locale-provider';

describe('localizedPath', () => {
  it('cambia solo el idioma de la dirección', () => {
    expect(localizedPath('/es', 'ca')).toBe('/ca');
    expect(localizedPath('/es/login', 'ca')).toBe('/ca/login');
    expect(localizedPath('/ca/login/', 'es')).toBe('/es/login/');
  });
});
