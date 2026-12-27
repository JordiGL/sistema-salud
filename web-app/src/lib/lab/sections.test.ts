import { describe, expect, it } from 'vitest';
import { LAB_SECTIONS } from './catalog';
import { SECTION_ORDER, sectionOf } from './sections';

describe('apartados de «Análisis»', () => {
  it('las de serie van por su clave y las propias por su nombre, en los dos idiomas', () => {
    expect(sectionOf('ca125', 'CA125')).toBe('markers');
    expect(sectionOf('hba1c', 'HbA1c')).toBe('chemistry');
    expect(sectionOf('custom:1', 'Hematòcrit')).toBe('blood');
    expect(sectionOf('custom:2', 'Ferritina')).toBe('vitamins');
    expect(sectionOf('custom:3', 'colesterol ldl')).toBe('lipids');
  });

  it('una que no está en el catálogo va a «Otras»', () => {
    expect(sectionOf('custom:4', 'Prueba inventada')).toBe('other');
  });

  it('todos los apartados del catálogo tienen sitio', () => {
    for (const section of LAB_SECTIONS) expect(SECTION_ORDER).toContain(section);
  });
});
