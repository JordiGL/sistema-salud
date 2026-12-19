/**
 * Las columnas de la tabla de «Registros» (MEJORAS-27), en el orden en que salen: una por
 * medida, por grupos. La cabecera, las filas y el botón «Columnas» leen esta lista.
 * La de acciones no está: no tiene datos y depende de los permisos.
 */
import type { Metric } from '@/types/metrics';
import { BUILT_IN_GROUP, type CustomMeasure, type MeasureGroup } from './custom-measures';
import { EXTRA_KEYS, EXTRA_MEASURES, isExtraMeasure } from './extra-measures';
import { measureValue, type ProfileMeasure } from './measures';

export interface HistoryColumn {
  /** La clave de la medida, o la del dato (fecha, contexto, lugar, nota). */
  key: string;
  /** Clave del nombre en `History.cols`; sin ella, es el nombre de la medida. */
  label?: 'date' | 'bp' | 'pulse' | 'spo2' | 'ca125' | 'context' | 'weight' | 'site' | 'note';
  /** La medida que enseña; «Lugar» va con el peso. */
  measure?: ProfileMeasure;
  /** El valor sale de `metric.values`. */
  inValues?: boolean;
  unit?: string;
  /** Grupo de «Nuevo registro»; la fecha, el contexto y la nota no tienen. */
  group?: MeasureGroup;
  /** Se puede ocultar en «Columnas», en el apartado de su grupo (sin grupo, en «Detalles»). */
  hideable?: boolean;
  sortable?: boolean;
  /** Grupo plegado: esta columna resume las que lleva. */
  summary?: HistoryColumn[];
  /** Raya a la izquierda: empieza un bloque. */
  divider?: boolean;
  headClass: string;
}

/** La antigua columna «Otras medidas»: quien la tenía oculta, oculta todas las que llevaba. */
export const LEGACY_VALUES = 'values';

const measureColumn = (key: ProfileMeasure, extra: Partial<HistoryColumn>): HistoryColumn => ({
  key,
  measure: key,
  hideable: true,
  sortable: true,
  headClass: 'min-w-[70px]',
  ...extra,
});

/** El orden de la tabla; no es el de «Nuevo registro». */
export const GROUP_ORDER: readonly MeasureGroup[] = ['vitals', 'lab', 'body'];

const LIST: HistoryColumn[] = [
  measureColumn('bloodPressure', { label: 'bp', unit: 'mmHg', headClass: 'min-w-[100px]' }),
  measureColumn('pulse', { label: 'pulse', unit: 'bpm', headClass: 'min-w-[60px]' }),
  measureColumn('spo2', { label: 'spo2', unit: '%', headClass: 'min-w-[60px]' }),
  measureColumn('ca125', { label: 'ca125', unit: 'U/ml' }),
  measureColumn('weight', { label: 'weight', unit: 'kg', headClass: 'min-w-[90px]' }),
  { key: 'weightLocation', label: 'site', measure: 'weight', group: 'body', hideable: true, sortable: true, headClass: 'min-w-[120px]' },
  ...EXTRA_KEYS.map((key) => measureColumn(key, { inValues: true, unit: EXTRA_MEASURES[key].unit })),
];
const BUILT_IN = LIST.map((column) => ({ ...column, group: BUILT_IN_GROUP[column.measure!] }));

/** Todas las columnas que puede haber, con las propias (no archivadas) al final de su grupo. */
export function historyColumns(custom: readonly CustomMeasure[] = []): HistoryColumn[] {
  const own = custom
    .filter((m) => !m.archived)
    .map((m) => measureColumn(m.key, { inValues: true, unit: m.unit, group: m.group }));
  return [
    { key: 'createdAt', label: 'date', sortable: true, headClass: 'w-px whitespace-nowrap' },
    ...GROUP_ORDER.flatMap((group) => [...BUILT_IN, ...own].filter((c) => c.group === group)),
    { key: 'measurementContext', label: 'context', hideable: true, sortable: true, headClass: 'w-px whitespace-nowrap' },
    { key: 'notes', label: 'note', hideable: true, headClass: 'w-px whitespace-nowrap' },
  ];
}

export interface ColumnContext {
  /** Medidas que lleva el perfil. */
  measures: readonly ProfileMeasure[];
  custom?: readonly CustomMeasure[];
  /** Todos los registros cargados, sin filtrar: una medida sin ningún valor no tiene columna. */
  data: readonly object[];
}

const hasValue = (data: readonly object[], measure: ProfileMeasure) =>
  data.some((item) => {
    const value = measureValue(item as Metric, measure);
    return value != null && value !== '';
  });

/** Las columnas que tienen sentido en este perfil y con estos datos (sin contar lo oculto). */
export function availableColumns({ measures, custom = [], data }: ColumnContext): HistoryColumn[] {
  return historyColumns(custom).filter(
    ({ measure }) =>
      !measure || ((custom.some((m) => m.key === measure) || measures.includes(measure)) && hasValue(data, measure)),
  );
}

export const isColumnHidden = (column: HistoryColumn, hidden: readonly string[]) =>
  hidden.includes(column.key) || (!!column.inValues && hidden.includes(LEGACY_VALUES));

/**
 * Las columnas que dibuja la tabla. `only` es la lista fija de la tabla bajo una gráfica,
 * donde no cuentan ni lo oculto ni que falten datos.
 */
export function visibleHistoryColumns(
  context: ColumnContext & { hidden: readonly string[]; only?: readonly string[] },
): HistoryColumn[] {
  const { hidden, only, custom } = context;
  const columns = only
    ? historyColumns(custom).filter(({ key }) => only.includes(key))
    : availableColumns(context).filter((column) => !isColumnHidden(column, hidden));
  return columns.map((column, i) => ({
    ...column,
    divider: column.key === 'notes' || (i > 0 && column.group !== columns[i - 1].group),
  }));
}

/** Valor por el que se ordena un registro; en la tensión, la sistólica. `undefined` = vacío. */
export function columnSortValue(item: object, key: string): number | string | undefined {
  const metric = item as Metric;
  if (key === 'bloodPressure') return metric.bloodPressure ? parseInt(metric.bloodPressure) : undefined;
  if (key === 'measurementContext' || key === 'weightLocation') return metric[key] || undefined;
  const value = isExtraMeasure(key) || key.startsWith('custom:') ? (metric.values as Record<string, unknown> | undefined)?.[key] : (item as Record<string, unknown>)[key];
  return value == null || value === '' ? undefined : Number(value);
}

/** Un grupo con columnas a la vista, desplegado o no. */
export interface ColumnGroup {
  id: MeasureGroup;
  open: boolean;
  columns: HistoryColumn[];
}

/** «Lugar» acompaña al peso: no cuenta como otra medida. */
export const summarized = (columns: readonly HistoryColumn[]) => columns.filter((c) => c.key !== 'weightLocation');

/**
 * Sustituye las columnas de cada grupo plegado por una sola que las resume. Sin nada
 * elegido todavía, se abre el primer grupo (Constantes, si tiene columnas).
 */
export function foldColumns(columns: readonly HistoryColumn[], chosen: readonly string[] | null) {
  const groups: ColumnGroup[] = [];
  for (const column of columns) {
    if (!column.group) continue;
    const group = groups.find((g) => g.id === column.group);
    if (group) group.columns.push(column);
    else groups.push({ id: column.group, open: false, columns: [column] });
  }
  const open = chosen ?? groups.slice(0, 1).map((g) => g.id);
  for (const group of groups) group.open = open.includes(group.id);

  const shown = columns.flatMap((column): HistoryColumn[] => {
    const group = groups.find((g) => g.id === column.group);
    if (!group || group.open) return [column];
    if (group.columns[0] !== column) return [];
    return [{ key: `group:${group.id}`, group: group.id, summary: group.columns, divider: column.divider, headClass: 'min-w-[96px]' }];
  });
  return { columns: shown, groups, open };
}

/** Lo que dice la celda de un grupo plegado. «Fuera» suma avisos y alertas. */
export function groupSummary(
  metric: object,
  columns: readonly HistoryColumn[],
  statuses: Partial<Record<string, string>>,
): { kind: 'none' | 'ok' | 'warning' | 'danger'; count: number } {
  let filled = 0;
  let out = 0;
  let danger = false;
  for (const { measure } of summarized(columns)) {
    const value = measureValue(metric as Metric, measure!);
    if (value == null || value === '') continue;
    filled++;
    const own = (measure === 'bloodPressure' ? ['systolic', 'diastolic'] : [measure!]).map((key) => statuses[key]);
    if (own.some((s) => s === 'warning' || s === 'danger')) out++;
    if (own.includes('danger')) danger = true;
  }
  if (out) return { kind: danger ? 'danger' : 'warning', count: out };
  return { kind: filled ? 'ok' : 'none', count: filled };
}
