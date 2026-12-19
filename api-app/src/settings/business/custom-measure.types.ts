// Sin dependencias de NestJS: la web carga estos tipos para su test de coincidencia.
import type { AlertType, TrendRule } from './default-thresholds.js';
import type { ExtraLevels } from './extra-measures.js';

/** Medidas que crea el usuario (MEJORAS-25, punto 3). Sus valores van en `values` como `custom:<id>`. */
export const MEASURE_GROUPS = ['vitals', 'body', 'lab'] as const;
export type MeasureGroup = (typeof MEASURE_GROUPS)[number];

export interface CustomMeasure extends ExtraLevels {
  /** Lo que se guarda en los registros: `custom:<id>`. */
  key: string;
  name: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  group: MeasureGroup;
  /** Tipo de aviso; null = aún sin elegir (no avisa por tendencia). */
  type: AlertType | null;
  trend: TrendRule;
  archived: boolean;
}
