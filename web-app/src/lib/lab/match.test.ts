import { describe, expect, it } from 'vitest';
import type { CustomMeasure } from '@/lib/custom-measures';
import { LAB_SECTIONS, LAB_TESTS, findTest, plainName, plainUnit } from './catalog';
import { matchReport, outOfRange, type ProfileMeasures } from './match';
import type { LabResult } from './parse';

// Todos los datos de este archivo son inventados.

const result = (name: string, value: number | string, unit: string, extra: Partial<LabResult> = {}): LabResult => ({
  section: 'HEMATOLOGIA',
  sample: '',
  code: null,
  name,
  value: typeof value === 'number' ? value : null,
  raw: String(value),
  unit,
  range: { min: null, max: null },
  flagged: false,
  doubts: [],
  line: `${name} ${value} ${unit}`,
  ...extra,
});

const own = (name: string, unit: string, extra: Partial<CustomMeasure> = {}): CustomMeasure => ({
  key: `custom:${name.length.toString(16).padStart(8, '0')}`,
  name,
  unit,
  decimals: 1,
  min: 0,
  max: 1000,
  group: 'lab',
  warning: { min: null, max: null },
  danger: { min: null, max: null },
  type: null,
  trend: { days: null, warningPct: null, dangerPct: null } as unknown as CustomMeasure['trend'],
  archived: false,
  ...extra,
});

const profile = (custom: CustomMeasure[] = [], extra: Partial<ProfileMeasures> = {}): ProfileMeasures => ({
  measures: ['pulse', 'ca125', ...custom.filter((m) => !m.archived).map((m) => m.key)],
  custom,
  isOwner: true,
  ...extra,
});

const match = (results: LabResult[], who = profile(), locale: 'es' | 'ca' = 'es') => matchReport({ results }, who, locale);

describe('catálogo de análisis', () => {
  it('no repite pruebas, códigos ni nombres, y caben en una medida propia', () => {
    const unique = (list: string[]) => expect(list.filter((x, i) => list.indexOf(x) !== i)).toEqual([]);
    unique(LAB_TESTS.map((t) => t.id));
    unique(LAB_TESTS.flatMap((t) => t.codes));
    unique(LAB_TESTS.map((t) => t.name.es));
    unique(LAB_TESTS.map((t) => t.name.ca));
    for (const t of LAB_TESTS) {
      expect([t.id, t.unit.length <= 12, t.name.es.length <= 40, t.name.ca.length <= 40, t.min < t.max]).toEqual([t.id, true, true, true, true]);
      expect(t.codes.every((code) => /^\d{1,7}-\d$/.test(code))).toBe(true);
      expect(LAB_SECTIONS).toContain(t.section);
    }
  });

  it('los códigos llevan bien su última cifra, que es de control', () => {
    // La de los LOINC es la de Luhn: una cifra bailada se nota.
    const check = (digits: string) => {
      const sum = [...digits].reverse().reduce((total, char, i) => {
        const n = Number(char) * (i % 2 === 0 ? 2 : 1);
        return total + (n > 9 ? n - 9 : n);
      }, 0);
      return String((10 - (sum % 10)) % 10);
    };
    for (const code of LAB_TESTS.flatMap((t) => t.codes)) {
      const [digits, last] = code.split('-');
      expect([code, check(digits)]).toEqual([code, last]);
    }
  });

  it('la unidad de cada prueba es una de las que sabe leer, sin conversión', () => {
    for (const t of LAB_TESTS) expect([t.id, t.units[plainUnit(t.unit)]]).toEqual([t.id, 1]);
  });

  it.each([
    [['x10E3/μL', 'x10E3/µL', '10^3/uL', '10³/µL', 'x10*3/uL'], 'e3/ul'],
    [['x10E6/μL', '10⁶/µL'], 'e6/ul'],
    [['10¹²/L', '10^12/L'], 'e12/l'],
    [['U.I.', 'UI', 'u'], 'u'],
    [['UI/L', 'IU/L', 'U/l'], 'u/l'],
    [['mcg/dL', 'μg/dL'], 'ug/dl'],
    [['µUI/mL', 'uIU/mL'], 'uu/ml'],
    [['mil/mm³'], 'mil/mm3'],
    [['mL/min/1,73m2', 'mL/min/1.73 m2'], 'ml/min/173m2'],
  ])('la misma unidad escrita de otra forma: %j', (units, plain) => {
    expect(units.map(plainUnit)).toEqual(units.map(() => plain));
  });

  it('sin código, se reconoce por el nombre en los dos idiomas y por la unidad', () => {
    expect(findTest(null, 'C-LDL', 'mg/dL')?.id).toBe('ldl');
    expect(findTest(null, 'Triglicèrids', 'mg/dL')?.id).toBe('triglycerides');
    expect(findTest(null, 'GLUCOSA SERUM', 'mg/dL')?.id).toBe('glucose');
    expect(findTest(null, 'Neutrófilos', '%')?.id).toBe('neutrophilsPct');
    expect(findTest(null, 'Neutrófilos', 'x10E3/µL')?.id).toBe('neutrophils');
    expect(findTest(null, 'Plaquetas', 'mg/dL')).toBeUndefined();
    // Como los escribe otro laboratorio, con la muestra detrás.
    const others: [string, string, string][] = [
      ['Volum corpuscular mig-Sang', 'fL', 'mcv'],
      ['Hemoglobina corpuscular mitja-Sang', 'pg', 'mch'],
      ['C.H.C.M-Sang', 'g/dL', 'mchc'],
      ['A.D.E-Sang', '%', 'rdw'],
      ['Eritròcits-Sang', '10^6/µL', 'redCells'],
      ['Volum plaquetari mig-Sang', 'fL', 'mpv'],
      ['Neutròfils %-Sang', '%', 'neutrophilsPct'],
      ['Neutròfils-Sang', '10^3/µL', 'neutrophils'],
      ['Filtrat glomerular (CKD-EPI)', 'ml/min/1.73', 'egfr'],
      ['Aspartat aminotransferasa (GOT)-Sèrum', 'U/L', 'ast'],
      ['Alanina aminotransferasa (GPT)-Sèrum', 'U/L', 'alt'],
      ['Gamma-glutamiltransferasa (GGT)-Sèrum', 'U/L', 'ggt'],
      ['Bilirubina total-Sèrum', 'mg/dL', 'bilirubin'],
      ['Antigen CA-125-Sèrum', 'U/mL', 'ca125'],
      ['Eritroblats%-Sang', '%', 'nrbcPct'],
      ['Eritroblats-Sang', '', 'nrbc'],
    ];
    expect(others.map(([name, unit]) => findTest(null, name, unit)?.id)).toEqual(others.map(([, , id]) => id));
    // Con código manda el código, aunque el nombre se parezca al de otra.
    expect(findTest('99999-9', 'Glucosa', 'mg/dL')).toBeUndefined();
    expect(plainName('Àcid úric  (sèrum)')).toBe('acid uric');
  });
});

describe('repartir lo leído', () => {
  it('separa lo que ya se lleva, lo nuevo y lo que no se puede guardar', () => {
    const { carried, fresh, skipped } = match([
      result('HEMOGRAMA AUTOMATIC', '', '', { code: '58410-2', value: null }),
      result('CA-125 SERUM', 14, 'U/mL', { code: '10334-1', range: { min: 0, max: 35 } }),
      result('HEMOGLOBINA', 11.4, 'g/dL', { code: '718-7', range: { min: 12, max: 18 } }),
      result('CAIATS', '-', '%', { code: '764-1' }),
      result('PROTEINA C REACTIVA', '<0.5', 'mg/L', { code: '1988-5' }),
      result('SEROLOGIA', 'Negatiu', '', { code: '5196-1' }),
      result('VITAMINA K', 3, 'ng/mL'),
    ]);
    expect(carried.map((r) => [r.key, r.value, r.change])).toEqual([['ca125', 14, 'none']]);
    expect(fresh).toEqual([
      expect.objectContaining({ id: 'hemoglobin', key: null, name: 'Hemoglobina', value: 11.4, unit: 'g/dL', section: 'blood', change: 'create', range: { min: 12, max: 18 } }),
    ]);
    expect(skipped.map((s) => s.reason)).toEqual(['empty', 'inexact', 'text', 'unknown']);
  });

  it('no mezcla la orina con la sangre, ni por el apartado ni por el nombre', () => {
    const { carried, fresh, skipped } = match([
      result('GLUCOSA', 15, 'mg/dL', { section: 'ORINA / ORINA' }),
      result('CREATININA', 90, 'mg/dL', { sample: 'orina' }),
      result('LEUCOCITS ORINA', 3, 'x10E3/µL', { code: '6690-2' }),
      result('CREATININA URINÀRIA', 90, 'mg/dL'),
    ]);
    expect([...carried, ...fresh]).toEqual([]);
    expect(skipped.map((s) => s.reason)).toEqual(['notBlood', 'notBlood', 'notBlood', 'notBlood']);
  });

  it('usa la medida propia que ya se tiene, esté en el idioma que esté', () => {
    const mine = own('Plaquetes', '10³/µL');
    const { carried } = match([result('PLAQUETAS', 231, 'x10E3/μL', { code: '777-3' })], profile([mine]), 'es');
    expect(carried).toEqual([expect.objectContaining({ key: mine.key, name: 'Plaquetes', max: 1000 })]);
  });

  it('una prueba que no conoce vale si el perfil lleva una medida con su nombre y unidad', () => {
    const mine = own('Vitamina K', 'ng/mL');
    expect(match([result('VITAMINA K', 3, 'ng/mL')], profile([mine])).carried).toHaveLength(1);
    expect(match([result('VITAMINA K', 3, 'nmol/L')], profile([mine])).skipped[0].reason).toBe('unit');
  });

  it('una medida nueva se crea en la unidad del laboratorio, con sus límites y decimales', () => {
    const fresh = (name: string, value: number, unit: string, code: string) => match([result(name, value, unit, { code, range: { min: 0.6, max: 1.2 } })]).fresh[0];
    expect(fresh('MAGNESI', 0.8, 'mmol/L', '19123-9')).toMatchObject({ value: 0.8, unit: 'mmol/L', decimals: 2, min: 0.0823, max: 4.94, range: { min: 0.6, max: 1.2 } });
    expect(fresh('COLESTEROL', 5.2, 'mmol/L', '2093-3')).toMatchObject({ value: 5.2, unit: 'mmol/L', decimals: 2 });
    expect(fresh('CREATININA', 70, 'μmol/L', '2160-0')).toMatchObject({ value: 70, unit: 'µmol/L', decimals: 0 });
    // La misma unidad escrita de otra forma no cambia nada.
    expect(fresh('GOT', 15, 'U.I.', '1920-8')).toMatchObject({ value: 15, unit: 'U/L' });
  });

  it('cualquier prueba cabe en los límites de la API, en todas sus unidades', () => {
    for (const t of LAB_TESTS.filter((t) => !t.key)) {
      for (const unit of Object.keys(t.units).filter(Boolean)) {
        const [row] = match([result('X', 1, unit, { code: t.codes[0] })]).fresh;
        expect([t.id, unit, row.min < row.max, row.unit.length <= 12, row.decimals <= 3]).toEqual([t.id, unit, true, true, true]);
      }
    }
  });

  it('convierte solo las unidades que conoce, también el rango y hacia la de la medida que ya se lleva', () => {
    const chol = result('COLESTEROL', 5.2, 'mmol/L', { code: '2093-3', range: { min: null, max: 5 } });
    expect(match([chol], profile([own('Colesterol', 'mg/dL')])).carried[0]).toMatchObject({ value: 201.1, unit: 'mg/dL', range: { min: null, max: 193.4 } });
    const mine = own('Colesterol', 'mmol/L');
    expect(match([{ ...chol, value: 201, unit: 'mg/dL' }], profile([mine])).carried[0]).toMatchObject({ value: 5.2, unit: 'mmol/L' });
    expect(match([{ ...chol, unit: 'g/L' }]).skipped[0].reason).toBe('unit');
    // Sin conversión, el número no se toca.
    expect(match([result('GLUCOSA', 92.35, 'mg/dL', { code: '2345-7' })]).fresh[0].value).toBe(92.35);
  });

  it('no crea otra medida con el nombre de una que está en una unidad desconocida', () => {
    const { fresh, skipped } = match([result('HEMOGLOBINA', 12, 'g/dL', { code: '718-7' })], profile([own('Hemoglobina', 'mmol/L')]));
    expect(fresh).toEqual([]);
    expect(skipped[0].reason).toBe('unit');
  });

  it('recupera la archivada en lugar de crear otra', () => {
    const old = own('Hemoglobina', 'g/dL', { archived: true });
    expect(match([result('HEMOGLOBINA', 12, 'g/dL', { code: '718-7' })], profile([old])).fresh[0]).toMatchObject({ key: old.key, change: 'restore' });
  });

  it('las de serie desactivadas las activa el propietario; a un editor le salen bloqueadas', () => {
    const glucose = [result('GLUCOSA', 92, 'mg/dL', { code: '2345-7' })];
    expect(match(glucose).fresh[0]).toMatchObject({ key: 'glucose', change: 'enable' });
    expect(match(glucose, profile([], { isOwner: false })).fresh[0].change).toBe('locked');
  });

  it('una prueba repetida sale una vez; si los valores no coinciden, como dudosa', () => {
    const hb = (value: number) => result('HEMOGLOBINA', value, 'g/dL', { code: '718-7' });
    const same = match([hb(12), hb(12)]);
    expect([same.fresh.length, same.fresh[0].doubts, same.skipped[0].reason]).toEqual([1, [], 'repeated']);
    expect(match([hb(12), hb(13)]).fresh[0]).toMatchObject({ value: 12, doubts: ['repeated'] });
  });

  it('dice si un valor está por encima o por debajo del rango del laboratorio', () => {
    expect(outOfRange(11, { min: 12, max: 18 })).toBe('low');
    expect(outOfRange(19, { min: 12, max: 18 })).toBe('high');
    expect(outOfRange(12, { min: 12, max: null })).toBeNull();
  });
});
