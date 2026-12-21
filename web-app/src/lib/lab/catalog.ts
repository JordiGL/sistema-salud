import type { ProfileMeasure } from '@/lib/measures';

/** Apartado con el que se agrupan en el repaso (`LabImport.sections.*`). */
export type LabSection = 'blood' | 'chemistry' | 'lipids' | 'vitamins' | 'markers';
export const LAB_SECTIONS: readonly LabSection[] = ['blood', 'chemistry', 'lipids', 'vitamins', 'markers'];

/** Una prueba de sangre que se sabe reconocer. */
export interface LabTest {
  id: string;
  section: LabSection;
  /** Códigos LOINC: los mismos en todos los laboratorios. */
  codes: readonly string[];
  /** Cómo se llamará la medida si se crea. Los dos: también sirve para encontrar la que ya se tiene. */
  name: { es: string; ca: string };
  /** Otras formas de escribirla, para informes sin código y medidas creadas a mano. */
  aliases?: readonly string[];
  /** La medida de serie, si la hay; las demás se crean como propias. */
  key?: ProfileMeasure;
  unit: string;
  /** Por cuánto se multiplica cada unidad para pasarla a `unit`. Escritas como las deja `plainUnit`. */
  units: Readonly<Record<string, number>>;
  decimals: number;
  /** Valores posibles: fuera de ellos, se ha leído mal. */
  min: number;
  max: number;
}

// Las mismas unidades se escriben de muchas formas («U.I.» en un laboratorio, «U/L» en otro).
const PERCENT = { '%': 1 };
const FEMTO = { fl: 1, um3: 1 };
const GRAMS = { 'g/dl': 1, 'g/l': 0.1 };
const THOUSANDS = { 'e3/ul': 1, 'e9/l': 1, 'e3/mm3': 1, 'mil/mm3': 1, 'mil/ul': 1, 'k/ul': 1, 'k/mm3': 1, '/ul': 0.001, '/mm3': 0.001 };
const MILLIONS = { 'e6/ul': 1, 'e12/l': 1, 'e6/mm3': 1, 'mill/mm3': 1, 'mill/ul': 1, 'm/ul': 1 };
const ENZYME = { 'u/l': 1, u: 1 };
const MEQ = { 'meq/l': 1, 'mmol/l': 1 };
const NANOGRAMS = { 'ng/ml': 1, 'ug/l': 1 };
const TUMOR = { 'u/ml': 1, 'ku/l': 1 };
const RATE = { 'ml/min': 1, 'ml/min/173m2': 1, 'ml/min/173m^2': 1, 'ml/min/173': 1 };
/** mg/dL, y cuántos son un mmol/L o un µmol/L (depende de la molécula). */
const mgdl = (mmol?: number, micromol?: number): Record<string, number> => ({
  'mg/dl': 1,
  ...(mmol ? { 'mmol/l': mmol } : {}),
  ...(micromol ? { 'umol/l': micromol } : {}),
});

const PER_UL = '10³/µL';

type Names = LabTest['name'] | string;
type Rest = Pick<LabTest, 'unit' | 'units' | 'decimals' | 'min' | 'max'> & Partial<Pick<LabTest, 'aliases' | 'key'>>;
const test = (section: LabSection, id: string, codes: string, name: Names, rest: Rest): LabTest => ({
  id,
  section,
  codes: codes.split(' '),
  name: typeof name === 'string' ? { es: name, ca: name } : name,
  ...rest,
});

/** Un tipo de leucocito sale dos veces: contado y en porcentaje. Son dos medidas. */
const cells = (id: string, codes: string, pctCodes: string, es: string, ca: string, max: number): LabTest[] => [
  test('blood', id, codes, { es, ca }, { unit: PER_UL, units: THOUSANDS, decimals: 2, min: 0, max }),
  test('blood', `${id}Pct`, pctCodes, { es: `${es} (%)`, ca: `${ca} (%)` }, { aliases: [es, ca], unit: '%', units: PERCENT, decimals: 1, min: 0, max: 100 }),
];

/** El nombre solo y con sus siglas detrás: «Alanina aminotransferasa (GPT)». */
const withCode = (codes: string, ...names: string[]) => names.flatMap((name) => [name, ...codes.split(' ').map((code) => `${name} (${code})`)]);

const enzyme = (id: string, codes: string, name: string, aliases: string[]) =>
  test('chemistry', id, codes, name, { aliases, unit: 'U/L', units: ENZYME, decimals: 0, min: 0, max: 20000 });

export const LAB_TESTS: readonly LabTest[] = [
  // Hemograma
  test('blood', 'hemoglobin', '718-7', 'Hemoglobina', { aliases: ['Hb'], unit: 'g/dL', units: GRAMS, decimals: 1, min: 1, max: 30 }),
  test('blood', 'hematocrit', '4544-3 20570-8', { es: 'Hematocrito', ca: 'Hematòcrit' }, { unit: '%', units: { '%': 1, 'l/l': 100 }, decimals: 1, min: 5, max: 80 }),
  test('blood', 'redCells', '789-8 26453-1', { es: 'Hematíes', ca: 'Hematies' }, { aliases: ['Eritrocitos', 'Eritròcits', 'Glóbulos rojos', 'Glòbuls vermells'], unit: '10⁶/µL', units: MILLIONS, decimals: 2, min: 0.5, max: 12 }),
  test('blood', 'mcv', '787-2 30428-7', 'VCM', { aliases: ['Volumen corpuscular medio', 'Volum corpuscular mitjà', 'Volum corpuscular mig'], unit: 'fL', units: FEMTO, decimals: 1, min: 30, max: 180 }),
  test('blood', 'mch', '785-6 28539-5', 'HCM', { aliases: ['Hemoglobina corpuscular media', 'Hemoglobina corpuscular mitjana', 'Hemoglobina corpuscular mitja'], unit: 'pg', units: { pg: 1 }, decimals: 1, min: 5, max: 70 }),
  test('blood', 'mchc', '786-4 28540-3', 'CHCM', { aliases: ['CCMH', 'Concentración de hemoglobina corpuscular media'], unit: 'g/dL', units: { ...GRAMS, '%': 1 }, decimals: 1, min: 10, max: 60 }),
  test('blood', 'rdw', '788-0 30385-9', 'RDW', { aliases: ['ADE', 'IDE'], unit: '%', units: PERCENT, decimals: 1, min: 5, max: 50 }),
  test('blood', 'whiteCells', '6690-2 26464-8', { es: 'Leucocitos', ca: 'Leucòcits' }, { aliases: ['Glóbulos blancos', 'Glòbuls blancs'], unit: PER_UL, units: THOUSANDS, decimals: 2, min: 0, max: 500 }),
  ...cells('neutrophils', '751-8 26499-4', '770-8 26511-6', 'Neutrófilos', 'Neutròfils', 400),
  ...cells('lymphocytes', '731-0 26474-7', '736-9 26478-8', 'Linfocitos', 'Limfòcits', 400),
  ...cells('monocytes', '742-7 26484-6', '5905-5 26485-3', 'Monocitos', 'Monòcits', 200),
  ...cells('eosinophils', '711-2 26449-9', '713-8 26450-7', 'Eosinófilos', 'Eosinòfils', 200),
  ...cells('basophils', '704-7 26444-0', '706-2 30180-4', 'Basófilos', 'Basòfils', 100),
  // Algunos laboratorios dan el contado sin unidad.
  test('blood', 'nrbc', '771-6 30392-5', { es: 'Eritroblastos', ca: 'Eritroblasts' }, { aliases: ['Eritroblats'], unit: PER_UL, units: { ...THOUSANDS, '': 1 }, decimals: 2, min: 0, max: 100 }),
  test('blood', 'nrbcPct', '58413-6 19048-8', { es: 'Eritroblastos (%)', ca: 'Eritroblasts (%)' }, { aliases: ['Eritroblats (%)', 'Eritroblastos', 'Eritroblasts', 'Eritroblats'], unit: '%', units: PERCENT, decimals: 1, min: 0, max: 100 }),
  test('blood', 'platelets', '777-3 26515-7', { es: 'Plaquetas', ca: 'Plaquetes' }, { unit: PER_UL, units: THOUSANDS, decimals: 0, min: 0, max: 3000 }),
  test('blood', 'mpv', '28542-9 32623-1', 'VPM', { aliases: ['Volumen plaquetario medio', 'Volum plaquetari mitjà', 'Volum plaquetari mig'], unit: 'fL', units: FEMTO, decimals: 1, min: 3, max: 30 }),
  test('blood', 'esr', '4537-7 30341-2', 'VSG', { aliases: ['Velocidad de sedimentación', 'Velocitat de sedimentació'], unit: 'mm/h', units: { 'mm/h': 1, mm: 1 }, decimals: 0, min: 0, max: 200 }),

  // Bioquímica
  test('chemistry', 'glucose', '2345-7 1558-6 2339-0', 'Glucosa', { key: 'glucose', unit: 'mg/dL', units: mgdl(18.016), decimals: 0, min: 10, max: 1000 }),
  test('chemistry', 'hba1c', '4548-4 17856-6', 'HbA1c', { key: 'hba1c', aliases: ['Hemoglobina glicada', 'Hemoglobina glicosilada', 'Hemoglobina A1c'], unit: '%', units: PERCENT, decimals: 1, min: 2, max: 20 }),
  test('chemistry', 'urea', '3091-6 22664-7', 'Urea', { unit: 'mg/dL', units: mgdl(6.006), decimals: 0, min: 1, max: 600 }),
  test('chemistry', 'creatinine', '2160-0 14682-9', 'Creatinina', { unit: 'mg/dL', units: mgdl(undefined, 1 / 88.42), decimals: 2, min: 0.05, max: 30 }),
  test('chemistry', 'egfr', '62238-1 98979-8 33914-3 69405-9', { es: 'Filtrado glomerular', ca: 'Filtrat glomerular' }, { aliases: ['FGe', 'eGFR', 'CKD-EPI', 'Filtrado glomerular (CKD-EPI)', 'Filtrat glomerular (CKD-EPI)'], unit: 'mL/min', units: RATE, decimals: 0, min: 1, max: 250 }),
  test('chemistry', 'uricAcid', '3084-1 14933-6', { es: 'Ácido úrico', ca: 'Àcid úric' }, { aliases: ['Urato', 'Urat'], unit: 'mg/dL', units: mgdl(undefined, 1 / 59.48), decimals: 1, min: 0.1, max: 30 }),
  test('chemistry', 'sodium', '2951-2', { es: 'Sodio', ca: 'Sodi' }, { aliases: ['Ión sodio', 'Ió sodi'], unit: 'mmol/L', units: MEQ, decimals: 0, min: 90, max: 200 }),
  test('chemistry', 'potassium', '2823-3', { es: 'Potasio', ca: 'Potassi' }, { aliases: ['Ión potasio', 'Ió potassi'], unit: 'mmol/L', units: MEQ, decimals: 1, min: 1, max: 12 }),
  test('chemistry', 'calcium', '17861-6 2000-8', { es: 'Calcio', ca: 'Calci' }, { unit: 'mg/dL', units: mgdl(4.008), decimals: 1, min: 2, max: 25 }),
  test('chemistry', 'magnesium', '19123-9 2601-3', { es: 'Magnesio', ca: 'Magnesi' }, { unit: 'mg/dL', units: mgdl(2.431), decimals: 2, min: 0.2, max: 12 }),
  test('chemistry', 'phosphate', '2777-1 14879-1', { es: 'Fósforo', ca: 'Fòsfor' }, { aliases: ['Fosfato', 'Fosfat'], unit: 'mg/dL', units: mgdl(3.097), decimals: 1, min: 0.2, max: 25 }),
  test('chemistry', 'albumin', '1751-7', 'Albúmina', { unit: 'g/dL', units: GRAMS, decimals: 1, min: 0.5, max: 10 }),
  test('chemistry', 'proteins', '2885-2', { es: 'Proteínas totales', ca: 'Proteïnes totals' }, { unit: 'g/dL', units: GRAMS, decimals: 1, min: 1, max: 20 }),
  test('chemistry', 'crp', '1988-5 30522-7', { es: 'Proteína C reactiva', ca: 'Proteïna C reactiva' }, { aliases: ['PCR'], unit: 'mg/L', units: { 'mg/l': 1, 'mg/dl': 10 }, decimals: 1, min: 0, max: 1000 }),
  enzyme('ast', '1920-8 30239-8', 'GOT (AST)', ['GOT', 'AST', 'ASAT', ...withCode('GOT AST', 'Aspartato aminotransferasa', 'Aspartat aminotransferasa')]),
  enzyme('alt', '1742-6 1743-4 1744-2', 'GPT (ALT)', ['GPT', 'ALT', 'ALAT', ...withCode('GPT ALT', 'Alanina aminotransferasa')]),
  enzyme('ggt', '2324-2', 'GGT', ['Gamma GT', ...withCode('GGT', 'Gamma glutamil transferasa', 'Gamma glutamiltransferasa')]),
  enzyme('alp', '6768-6', 'Fosfatasa alcalina', ['FA', 'ALP']),
  enzyme('ldh', '2532-0 14804-9 14805-6', 'LDH', ['Lactato deshidrogenasa', 'Lactat deshidrogenasa']),
  test('chemistry', 'bilirubin', '1975-2 14631-6', { es: 'Bilirrubina total', ca: 'Bilirubina total' }, { aliases: ['Bilirrubina', 'Bilirubina'], unit: 'mg/dL', units: mgdl(undefined, 1 / 17.1), decimals: 2, min: 0, max: 60 }),
  test('chemistry', 'bilirubinDirect', '1968-7 14629-0', { es: 'Bilirrubina directa', ca: 'Bilirubina directa' }, { unit: 'mg/dL', units: mgdl(undefined, 1 / 17.1), decimals: 2, min: 0, max: 50 }),

  // Lípidos
  test('lipids', 'cholesterol', '2093-3 14647-2', 'Colesterol total', { aliases: ['Colesterol'], unit: 'mg/dL', units: mgdl(38.67), decimals: 0, min: 20, max: 1000 }),
  test('lipids', 'hdl', '2085-9 14646-4', 'Colesterol HDL', { aliases: ['HDL', 'HDL colesterol', 'c-HDL'], unit: 'mg/dL', units: mgdl(38.67), decimals: 0, min: 1, max: 250 }),
  test('lipids', 'ldl', '13457-7 2089-1 18262-6 22748-8 39469-2', 'Colesterol LDL', { aliases: ['LDL', 'LDL colesterol', 'c-LDL'], unit: 'mg/dL', units: mgdl(38.67), decimals: 0, min: 1, max: 800 }),
  test('lipids', 'triglycerides', '2571-8 14927-8', { es: 'Triglicéridos', ca: 'Triglicèrids' }, { unit: 'mg/dL', units: mgdl(88.57), decimals: 0, min: 5, max: 10000 }),

  // Hierro y vitaminas
  test('vitamins', 'iron', '2498-4 14798-3', { es: 'Hierro', ca: 'Ferro' }, { aliases: ['Sideremia'], unit: 'µg/dL', units: { 'ug/dl': 1, 'umol/l': 5.585 }, decimals: 0, min: 1, max: 1000 }),
  test('vitamins', 'ferritin', '2276-4', 'Ferritina', { unit: 'ng/mL', units: NANOGRAMS, decimals: 0, min: 0, max: 100000 }),
  test('vitamins', 'transferrin', '3034-6', 'Transferrina', { unit: 'mg/dL', units: { 'mg/dl': 1, 'g/l': 100 }, decimals: 0, min: 20, max: 1000 }),
  test('vitamins', 'transferrinSaturation', '2502-3', { es: 'Saturación de transferrina', ca: 'Saturació de transferrina' }, { aliases: ['IST'], unit: '%', units: PERCENT, decimals: 0, min: 0, max: 100 }),
  test('vitamins', 'b12', '2132-9 14685-2', 'Vitamina B12', { aliases: ['B12', 'Cobalamina'], unit: 'pg/mL', units: { 'pg/ml': 1, 'ng/l': 1, 'pmol/l': 1.355 }, decimals: 0, min: 10, max: 10000 }),
  test('vitamins', 'folate', '2284-8 14732-2', { es: 'Ácido fólico', ca: 'Àcid fòlic' }, { aliases: ['Folato', 'Folat'], unit: 'ng/mL', units: { ...NANOGRAMS, 'nmol/l': 1 / 2.266 }, decimals: 1, min: 0.1, max: 100 }),
  test('vitamins', 'vitaminD', '1989-3 62292-8 14635-7', 'Vitamina D', { aliases: ['25 OH vitamina D', '25 hidroxivitamina D', '25 hidroxi vitamina D'], unit: 'ng/mL', units: { ...NANOGRAMS, 'nmol/l': 1 / 2.496 }, decimals: 1, min: 1, max: 300 }),

  // Hormonas y marcadores
  test('markers', 'tsh', '3016-3 11580-8', 'TSH', { aliases: ['Tirotropina'], unit: 'mUI/L', units: { 'mu/l': 1, 'uu/ml': 1 }, decimals: 2, min: 0, max: 200 }),
  test('markers', 't4', '3024-7 14920-3', { es: 'T4 libre', ca: 'T4 lliure' }, { aliases: ['Tiroxina libre', 'Tiroxina lliure'], unit: 'ng/dL', units: { 'ng/dl': 1, 'pmol/l': 1 / 12.87 }, decimals: 2, min: 0, max: 20 }),
  test('markers', 'ca125', '10334-1', 'CA-125', { key: 'ca125', aliases: ['CA125', 'Antígeno CA 125', 'Antigen CA 125'], unit: 'U/mL', units: TUMOR, decimals: 1, min: 0, max: 100000 }),
  test('markers', 'ca199', '24108-3', 'CA 19-9', { aliases: ['Antígeno CA 19-9', 'Antigen CA 19-9'], unit: 'U/mL', units: TUMOR, decimals: 1, min: 0, max: 1000000 }),
  test('markers', 'ca153', '6875-9', 'CA 15-3', { aliases: ['Antígeno CA 15-3', 'Antigen CA 15-3'], unit: 'U/mL', units: TUMOR, decimals: 1, min: 0, max: 100000 }),
  test('markers', 'cea', '2039-6', 'CEA', { aliases: ['Antígeno carcinoembrionario', 'Antigen carcinoembrionari'], unit: 'ng/mL', units: NANOGRAMS, decimals: 1, min: 0, max: 100000 }),
  test('markers', 'psa', '2857-1', 'PSA', { aliases: ['Antígeno prostático específico', 'Antigen prostàtic específic'], unit: 'ng/mL', units: NANOGRAMS, decimals: 2, min: 0, max: 10000 }),
];

const SUPERSCRIPT: Record<string, string> = { '²': '^2', '³': '^3', '⁶': '^6', '⁹': '^9' };

/** Una unidad, sin las diferencias que no cambian nada: «x10E3/μL», «10³/µL» y «10^3/uL» son «e3/ul». */
export function plainUnit(unit: string): string {
  return (
    unit
      .replace('¹²', '^12')
      .replace(/[²³⁶⁹]/g, (digit) => SUPERSCRIPT[digit])
      // La letra griega y el símbolo de micro son dos caracteres distintos que se ven igual.
      .replace(/[μµ]/g, 'u')
      .toLowerCase()
      .replace(/[\s.,]/g, '')
      .replace(/^mcg/, 'ug')
      .replace(/^gr\//, 'g/')
      .replace(/ui|iu/g, 'u')
      .replace(/^[x×*]?10(?:e|\^|\*{1,2})?(\d{1,2})(?=\/)/, 'e$1')
      .replace('mm^3', 'mm3')
      .replace('um^3', 'um3')
  );
}

/** De qué se hizo la prueba o cómo, que no cambia cuál es. */
const SPECIMEN = /\b(serum|serica|seric|serico|suero|srm|plasma|sang|sangre|venosa|automatic|automatico)\b/g;

/** Un nombre sin acentos, mayúsculas ni signos: «C-LDL» y «c LDL» son el mismo. */
export function plainName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, ' ')
    .replace(SPECIMEN, ' ')
    // «Eritroblats%» y «Eritroblats (%)» son lo mismo.
    .replace(/%/g, ' %')
    .replace(/\s+/g, ' ')
    // Siglas con puntos: «C.H.C.M» es «CHCM».
    .replace(/\b([a-z]) (?=[a-z]\b)/g, '$1')
    .trim();
}

export const testNames = (item: LabTest): Set<string> => new Set([item.name.es, item.name.ca, ...(item.aliases ?? [])].map(plainName));

/** Por código si lo trae; si no, por el nombre y con una unidad que le vaya. */
export function findTest(code: string | null, name: string, unit: string): LabTest | undefined {
  if (code) return LAB_TESTS.find((item) => item.codes.includes(code));
  const plain = plainName(name);
  return LAB_TESTS.find((item) => plainUnit(unit) in item.units && testNames(item).has(plain));
}
