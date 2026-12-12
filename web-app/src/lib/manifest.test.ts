import { describe, expect, it } from 'vitest';
import { buildManifest } from './manifest';

describe('buildManifest', () => {
  it('abre la app en el idioma con el que se instaló', () => {
    expect(buildManifest('ca')).toMatchObject({ lang: 'ca', start_url: '/ca' });
    expect(buildManifest('ca').description).toMatch(/llindars/);
  });

  it('usa castellano si el idioma no existe o no se indica', () => {
    expect(buildManifest('fr')).toMatchObject({ lang: 'es', start_url: '/es' });
    expect(buildManifest(null).start_url).toBe('/es');
  });

  it('tiene accesos directos a nuevo registro y a las gráficas, en el idioma', () => {
    expect(buildManifest('es').shortcuts).toMatchObject([
      { name: 'Nuevo registro', url: '/es?nuevo=1' },
      { name: 'Gráficas', url: '/es?seccion=tension' },
    ]);
    expect(buildManifest('ca').shortcuts?.[0]).toMatchObject({ name: 'Nou registre', url: '/ca?nuevo=1' });
  });

  it('incluye iconos PNG de 192 y 512 y uno adaptable', () => {
    const icons = buildManifest('es').icons ?? [];
    expect(icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(icons.some((i) => i.purpose === 'maskable')).toBe(true);
  });
});
