import type { CustomMeasure } from '@/lib/custom-measures';
import { EXTRA_MEASURES, isExtraMeasure } from '@/lib/extra-measures';
import type { ProfileMeasure } from '@/lib/measures';
import { findTest, plainName, plainUnit, testNames, type LabSection, type LabTest } from './catalog';
import type { Doubt, LabReport, LabResult } from './parse';

/** Por qué un resultado no se puede guardar (`LabImport.skipped.*`). */
export type SkipReason =
  /** El laboratorio no dio resultado. */
  | 'empty'
  /** «<5»: no es un número exacto. */
  | 'inexact'
  /** «Negatiu»: no es un número. */
  | 'text'
  /** No es una prueba del catálogo, ni se llama como ninguna medida del perfil. */
  | 'unknown'
  /** De orina u otra muestra: no se mezcla con la sangre. */
  | 'notBlood'
  /** No se sabe pasar a la unidad de la medida. */
  | 'unit'
  /** Sale otra vez en el mismo informe. */
  | 'repeated';

export interface SkippedResult {
  reason: SkipReason;
  name: string;
  raw: string;
  unit: string;
}

/** Los valores de referencia del laboratorio. */
export type LabRange = LabResult['range'];

/** Un resultado que se puede guardar, ya en la unidad de su medida. */
export interface LabRow {
  /** Su sitio en el informe: el mismo aunque se cambie de perfil. */
  index: number;
  id: string;
  name: string;
  value: number;
  unit: string;
  decimals: number;
  /** Límites de la medida: fuera de ellos no se puede guardar. */
  min: number;
  max: number;
  range: LabRange;
  doubts: (Doubt | 'repeated')[];
  /** La línea del PDF, para comparar. */
  line: string;
  section: LabSection;
  /** Qué pasa con la medida al guardarlo. `locked`: hay que activarla y solo puede el propietario. */
  change: 'none' | 'create' | 'enable' | 'restore' | 'locked';
  /** Clave de la medida; null si hay que crearla. */
  key: ProfileMeasure | null;
}

export interface MatchedReport {
  /** Medidas que el perfil ya lleva. */
  carried: LabRow[];
  /** Las que no: se eligen una a una. */
  fresh: LabRow[];
  skipped: SkippedResult[];
}

export interface ProfileMeasures {
  /** Activas en el perfil. */
  measures: readonly ProfileMeasure[];
  /** Propias, archivadas incluidas. */
  custom: readonly CustomMeasure[];
  /** Puede activar las de serie. */
  isOwner: boolean;
}

const NOT_BLOOD = /orina|urin|femt|heces|excrement|liquid|cefalorraqu|esput|saliva|semen/;

function whySkipped(result: LabResult): SkipReason | null {
  if (NOT_BLOOD.test(plainName(`${result.section} ${result.sample} ${result.name}`))) return 'notBlood';
  if (result.value !== null) return null;
  if (/^[-–—]*$/.test(result.raw)) return 'empty';
  return /^[<>≤≥]/.test(result.raw) ? 'inexact' : 'text';
}

type Units = LabTest['units'];
/** La medida a la que va el resultado: una que ya existe o la que se crearía. */
type Target = Pick<LabRow, 'id' | 'key' | 'name' | 'unit' | 'decimals' | 'min' | 'max' | 'change'>;

/** Una medida propia que se llame así y esté en una unidad que se sepa usar; antes una activa. */
function findOwn(names: Set<string>, units: Units, custom: readonly CustomMeasure[]) {
  const same = custom.filter((measure) => names.has(plainName(measure.name)));
  const fits = same.filter((measure) => plainUnit(measure.unit) in units);
  return {
    own: fits.find((measure) => !measure.archived) ?? fits[0],
    /** Hay una activa con ese nombre a la que no le vale: crear otra igual confundiría. */
    clash: !fits.length && same.some((measure) => !measure.archived),
  };
}

function findTarget(result: LabResult, item: LabTest | undefined, units: Units, profile: ProfileMeasures, locale: 'es' | 'ca'): Target | SkipReason {
  const { measures, custom, isOwner } = profile;
  if (item?.key) {
    const { key, name, unit } = item;
    const { decimals, min, max } = isExtraMeasure(key) ? EXTRA_MEASURES[key] : item;
    return { id: key, key, name: name[locale], unit, decimals, min, max, change: measures.includes(key) ? 'none' : isOwner ? 'enable' : 'locked' };
  }
  const { own, clash } = findOwn(item ? testNames(item) : new Set([plainName(result.name)]), units, custom);
  if (own) {
    const { key, name, unit, decimals, min, max, archived } = own;
    return { id: key, key, name, unit, decimals, min, max, change: archived ? 'restore' : measures.includes(key) ? 'none' : 'enable' };
  }
  if (clash) return 'unit';
  if (!item) return 'unknown';
  const { id, name, unit, decimals, min, max } = item;
  return { id, key: null, name: name[locale], unit, decimals, min, max, change: 'create' };
}

/**
 * Una medida nueva se crea en la unidad del laboratorio: 0,75 mmol/L se guardan así, y no en mg/dL.
 * `factor` es por cuánto se multiplica esa unidad para pasarla a la del catálogo.
 */
function inUnitOf(result: LabResult, target: Target, factor: number): Target {
  const limit = (value: number) => Number((value / factor).toPrecision(3));
  // Cuanto mayor es la unidad, más decimales hacen falta para la misma precisión. La API admite 3.
  const decimals = Math.min(3, Math.max(0, target.decimals + Math.round(Math.log10(factor))));
  // La letra griega y el símbolo de micro se ven igual: siempre el segundo, como en las demás.
  return { ...target, unit: result.unit.replace(/μ/g, 'µ'), decimals, min: limit(target.min), max: limit(target.max) };
}

function toRow(result: LabResult, index: number, profile: ProfileMeasures, locale: 'es' | 'ca'): LabRow | SkipReason {
  const unit = plainUnit(result.unit);
  const item = findTest(result.code, result.name, result.unit);
  // De una prueba que no está en el catálogo solo se conoce la unidad en la que viene.
  const units = item?.units ?? { [unit]: 1 };
  if (!(unit in units)) return 'unit';
  const found = findTarget(result, item, units, profile, locale);
  if (typeof found === 'string') return found;
  // Si solo se escribe de otra forma («U.I.»), se deja la del catálogo.
  const target = found.change === 'create' && units[unit] !== 1 ? inUnitOf(result, found, units[unit]) : found;

  // Una medida que ya existe tiene su unidad: el resultado se pasa a ella.
  const factor = units[unit] / (units[plainUnit(target.unit)] ?? 1);
  // Sin conversión, tal cual. Con ella, redondeado: 5,2 mmol/L son 201 mg/dL y no 201,08400000000003.
  const convert = (value: number) => (factor === 1 ? value : Number((value * factor).toFixed(target.decimals)));
  const { min, max } = result.range;
  return {
    ...target,
    index,
    value: convert(result.value as number),
    range: { min: min === null ? null : convert(min), max: max === null ? null : convert(max) },
    doubts: [...result.doubts],
    line: result.line,
    section: item?.section ?? 'chemistry',
  };
}

/** Reparte lo leído: lo que ya se lleva, lo nuevo y lo que no se puede guardar, con su porqué. */
export function matchReport(report: Pick<LabReport, 'results'>, profile: ProfileMeasures, locale: 'es' | 'ca'): MatchedReport {
  const rows = new Map<string, LabRow>();
  const skipped: SkippedResult[] = [];
  for (const [index, result] of report.results.entries()) {
    const { name, raw, unit } = result;
    // El título de un grupo de pruebas («HEMOGRAMA»), no una sin resultado.
    if (!raw && !unit) continue;
    const row = whySkipped(result) ?? toRow(result, index, profile, locale);
    if (typeof row === 'string') {
      skipped.push({ reason: row, name, raw, unit });
      continue;
    }
    const first = rows.get(row.id);
    if (!first) {
      rows.set(row.id, row);
      continue;
    }
    // Si los dos dicen lo mismo, da igual cuál; si no, hay que mirarlo.
    if (first.value !== row.value && !first.doubts.includes('repeated')) first.doubts.push('repeated');
    skipped.push({ reason: 'repeated', name, raw, unit });
  }
  const all = [...rows.values()];
  return {
    carried: all.filter((row) => row.change === 'none'),
    fresh: all.filter((row) => row.change !== 'none'),
    skipped,
  };
}

/** Fuera de los valores de referencia del laboratorio. */
export function outOfRange(value: number, { min, max }: LabRange): 'low' | 'high' | null {
  if (min !== null && value < min) return 'low';
  if (max !== null && value > max) return 'high';
  return null;
}
