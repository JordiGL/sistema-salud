import type { CustomMeasureRow } from '../persistence/custom-measure-row.js';
import type { CustomMeasure } from './custom-measures.js';
import type { ProfileMeasure } from './measures.js';

/** Un resultado de un análisis: de una medida que ya existe, o de una que hay que crear. */
export type LabResultInput =
  | { key: string; value: number }
  | { measure: Record<string, unknown>; value: number };

/** Lo que hay que cambiar en las medidas del perfil para guardar un análisis. Aún sin guardar. */
export interface LabMeasuresPlan {
  /** Valor de cada medida, con la clave que tendrá una vez creada. */
  values: [key: string, value: number][];
  created: CustomMeasureRow[];
  /** Identificadores de las propias que estaban archivadas y vuelven. */
  restored: string[];
  /** La lista completa de activas, o null si no cambia. */
  enabled: ProfileMeasure[] | null;
  /** Las propias tal como quedarán. */
  custom: CustomMeasure[];
}
