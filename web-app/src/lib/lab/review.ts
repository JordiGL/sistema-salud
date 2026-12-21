import type { LabResultInput } from '@/lib/api';
import { toAppDateTime } from '@/lib/app-time';
import { MAX_CUSTOM_MEASURES, type CustomMeasure } from '@/lib/custom-measures';
import { measureValue, type ProfileMeasure } from '@/lib/measures';
import { fromDevice } from '@/lib/source';
import type { Metric } from '@/types/metrics';
import type { LabRange, LabRow } from './match';

/** Lo que se ha tocado de una fila al repasar; lo demás, como se leyó. */
export interface RowEdit {
  checked?: boolean;
  value?: string;
  /** Avisos de una medida nueva; si no se tocan, los valores de referencia del laboratorio. */
  min?: string;
  max?: string;
}

/** Por qué una fila marcada no se puede guardar (`LabImport.rowErrors.*`). */
export type RowError = 'empty' | 'tooLow' | 'tooHigh' | 'warnings';

export interface ReviewedRow {
  row: LabRow;
  /** Lo que hay en el campo. */
  text: string;
  value: number | null;
  checked: boolean;
  /** Valor de esa medida ya apuntado ese día. */
  saved: number | null;
  /** Avisos que tendrá la medida, si es nueva. */
  warning: LabRange;
  error: RowError | null;
}

const toNumber = (text: string): number | null => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() === '' || Number.isNaN(value) ? null : value;
};

/** Lo ya apuntado ese día, por medida. Lo que mide un aparato en casa no es el mismo análisis. */
export function savedOnDay(metrics: readonly Metric[], day: string): (key: ProfileMeasure) => number | null {
  const sameDay = metrics.filter((metric) => !fromDevice(metric) && toAppDateTime(metric.createdAt).date === day);
  return (key) => {
    const value = sameDay.map((metric) => measureValue(metric, key)).find((v) => typeof v === 'number');
    return typeof value === 'number' ? value : null;
  };
}

function rowError(row: LabRow, value: number | null, warning: LabRange): RowError | null {
  if (value === null) return 'empty';
  if (value < row.min) return 'tooLow';
  if (value > row.max) return 'tooHigh';
  const crossed = warning.min !== null && warning.max !== null && warning.min > warning.max;
  return row.change === 'create' && crossed ? 'warnings' : null;
}

/**
 * Cómo queda una fila. De entrada se marcan las medidas que ya se llevan, salvo que haya algo que
 * mirar: una duda, un valor imposible o que ese día ya esté apuntada.
 */
export function reviewRow(row: LabRow, edit: RowEdit = {}, savedValue: (key: ProfileMeasure) => number | null): ReviewedRow {
  const text = edit.value ?? String(row.value);
  const value = toNumber(text);
  const warning = {
    min: edit.min === undefined ? row.range.min : toNumber(edit.min),
    max: edit.max === undefined ? row.range.max : toNumber(edit.max),
  };
  const saved = row.key ? savedValue(row.key) : null;
  const error = rowError(row, value, warning);
  // Con el valor leído, no con lo que se está escribiendo: al borrarlo para corregirlo seguiría marcada.
  const possible = row.value >= row.min && row.value <= row.max;
  const byDefault = row.change === 'none' && !row.doubts.length && saved === null && possible;
  return { row, text, value, warning, saved, error, checked: row.change !== 'locked' && (edit.checked ?? byDefault) };
}

/** Cuántas medidas propias más caben; negativo si con lo marcado se pasa del máximo. */
export function roomLeft(rows: readonly ReviewedRow[], custom: readonly CustomMeasure[]): number {
  const added = rows.filter(({ row, checked }) => checked && (row.change === 'create' || row.change === 'restore')).length;
  return MAX_CUSTOM_MEASURES - custom.filter((measure) => !measure.archived).length - added;
}

const NO_RANGE: LabRange = { min: null, max: null };

/** Lo marcado, como lo pide la API. Ni la línea del PDF ni el nombre salen de aquí. */
export function toLabResults(rows: readonly ReviewedRow[]): LabResultInput[] {
  return rows
    .filter(({ checked }) => checked)
    .map(({ row, value, warning }) => {
      const number = value as number;
      if (row.key) return { key: row.key, value: number };
      const { name, unit, decimals, min, max } = row;
      const warns = warning.min !== null || warning.max !== null;
      // Se crea como aviso y no como alerta: estar fuera del rango del laboratorio no es urgente de por sí.
      return { value: number, measure: { name, unit, decimals, min, max, warning, danger: NO_RANGE, group: 'lab', type: warns ? 'range' : null } };
    });
}
