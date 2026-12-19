/** Una fila de la tabla `custom_measures`. */
export interface CustomMeasureRow {
  id: string;
  name: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  warningMin: number | null;
  warningMax: number | null;
  dangerMin: number | null;
  dangerMax: number | null;
  group: string;
  archived: boolean;
  /** `{ type, trend }`; null en las creadas antes. */
  alerts?: unknown;
}
