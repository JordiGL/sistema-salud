// Copia exacta en la web (web-app/src/lib/lab-names.ts) y en la API (src/settings/business/lab-names.ts).

/** Medidas de un análisis que se llaman distinto en castellano y en catalán. */
export const LAB_NAMES: readonly (readonly [es: string, ca: string])[] = [
  ['Hematocrito', 'Hematòcrit'],
  ['Hematíes', 'Hematies'],
  ['Leucocitos', 'Leucòcits'],
  ['Neutrófilos', 'Neutròfils'],
  ['Neutrófilos (%)', 'Neutròfils (%)'],
  ['Linfocitos', 'Limfòcits'],
  ['Linfocitos (%)', 'Limfòcits (%)'],
  ['Monocitos', 'Monòcits'],
  ['Monocitos (%)', 'Monòcits (%)'],
  ['Eosinófilos', 'Eosinòfils'],
  ['Eosinófilos (%)', 'Eosinòfils (%)'],
  ['Basófilos', 'Basòfils'],
  ['Basófilos (%)', 'Basòfils (%)'],
  ['Eritroblastos', 'Eritroblasts'],
  ['Eritroblastos (%)', 'Eritroblasts (%)'],
  ['Plaquetas', 'Plaquetes'],
  ['Filtrado glomerular', 'Filtrat glomerular'],
  ['Ácido úrico', 'Àcid úric'],
  ['Sodio', 'Sodi'],
  ['Potasio', 'Potassi'],
  ['Calcio', 'Calci'],
  ['Magnesio', 'Magnesi'],
  ['Fósforo', 'Fòsfor'],
  ['Proteínas totales', 'Proteïnes totals'],
  ['Proteína C reactiva', 'Proteïna C reactiva'],
  ['Bilirrubina total', 'Bilirubina total'],
  ['Bilirrubina directa', 'Bilirubina directa'],
  ['Triglicéridos', 'Triglicèrids'],
  ['Hierro', 'Ferro'],
  ['Saturación de transferrina', 'Saturació de transferrina'],
  ['Ácido fólico', 'Àcid fòlic'],
  ['T4 libre', 'T4 lliure'],
];

/**
 * Una medida propia guarda un solo nombre, el del idioma en que se creó. Si es el de una prueba
 * conocida, sale en el idioma de quien la mira; si se le ha puesto otro, se respeta.
 */
export function labMeasureName(name: string, locale: 'es' | 'ca'): string {
  const pair = LAB_NAMES.find((names) => names.includes(name));
  return pair ? pair[locale === 'es' ? 0 : 1] : name;
}
