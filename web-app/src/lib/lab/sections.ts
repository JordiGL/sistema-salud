import { LAB_TESTS, plainName, testNames, type LabSection } from './catalog';

/** Orden de los apartados dentro de «Análisis»; `other`, las que no están en el catálogo. */
export const SECTION_ORDER = ['blood', 'vitamins', 'chemistry', 'lipids', 'markers', 'other'] as const satisfies readonly (LabSection | 'other')[];
export type MeasureSection = (typeof SECTION_ORDER)[number];

/** Apartado de una medida de análisis: por su clave si es de serie; si es propia, por su nombre. */
export function sectionOf(key: string, name: string): MeasureSection {
  const plain = plainName(name);
  const test = LAB_TESTS.find((item) => item.key === key) ?? LAB_TESTS.find((item) => testNames(item).has(plain));
  return test?.section ?? 'other';
}
