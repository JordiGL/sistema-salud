import { createRequire } from 'node:module';
import { describe, it, expect } from 'vitest';

const { pageKey, homeKey, SCREEN_PARAMS } = createRequire(import.meta.url)('../../public/sw-paths.js') as {
  pageKey: (href: string) => string;
  homeKey: (href: string) => string | null;
  SCREEN_PARAMS: string[];
};

describe('dirección de la página guardada sin conexión', () => {
  it('quita la pantalla pero deja el perfil', () => {
    expect(pageKey('https://x.test/es?perfil=p1&seccion=pulso')).toBe('https://x.test/es?perfil=p1');
    expect(pageKey('https://x.test/es?seccion=ajustes&pestana=cuenta&perfil=p1')).toBe('https://x.test/es?perfil=p1');
  });

  it('sin parámetros de pantalla no cambia nada', () => {
    expect(pageKey('https://x.test/es')).toBe('https://x.test/es');
    expect(pageKey('https://x.test/ca?perfil=p1')).toBe('https://x.test/ca?perfil=p1');
  });

  it('la página principal con perfil se guarda también como inicio de la app', () => {
    expect(homeKey('https://x.test/ca?perfil=p1')).toBe('https://x.test/ca');
    expect(homeKey('https://x.test/es/?perfil=p1&seccion=pulso')).toBe('https://x.test/es');
    expect(homeKey('https://x.test/ca')).toBeNull();
    expect(homeKey('https://x.test/ca/informe?perfil=p1')).toBeNull();
  });

  it('los nombres son los de la web', async () => {
    const { SECTION_PARAM, NEW_ENTRY_PARAM } = await import('./section');
    const { SETTINGS_PARAM } = await import('./profile-choice');
    expect(SCREEN_PARAMS).toEqual(expect.arrayContaining([SECTION_PARAM, SETTINGS_PARAM, NEW_ENTRY_PARAM]));
  });
});
