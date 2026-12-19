import type { MeasureGroup } from './custom-measures';

/**
 * Medidas habituales sin estándar Bluetooth, para no tener que saberse la unidad ni los
 * rangos al crearlas (MEJORAS-25, punto 3). Los rangos son orientativos, para adultos.
 * El nombre sale traducido: OptionLists.measures.suggestions.*
 */
export interface MeasureSuggestion {
  id: 'cholesterol' | 'hdl' | 'ldl' | 'triglycerides' | 'respiratoryRate' | 'pain';
  unit: string;
  decimals: number;
  min: number;
  max: number;
  group: MeasureGroup;
  warning: { min?: number; max?: number };
  danger: { min?: number; max?: number };
}

export const MEASURE_SUGGESTIONS: readonly MeasureSuggestion[] = [
  { id: 'cholesterol', unit: 'mg/dL', decimals: 0, min: 50, max: 500, group: 'lab', warning: { max: 199 }, danger: { max: 239 } },
  { id: 'hdl', unit: 'mg/dL', decimals: 0, min: 10, max: 150, group: 'lab', warning: { min: 40 }, danger: {} },
  { id: 'ldl', unit: 'mg/dL', decimals: 0, min: 20, max: 400, group: 'lab', warning: { max: 129 }, danger: { max: 159 } },
  { id: 'triglycerides', unit: 'mg/dL', decimals: 0, min: 20, max: 2000, group: 'lab', warning: { max: 149 }, danger: { max: 199 } },
  { id: 'respiratoryRate', unit: 'rpm', decimals: 0, min: 5, max: 60, group: 'vitals', warning: { min: 12, max: 20 }, danger: { min: 8, max: 25 } },
  { id: 'pain', unit: '/10', decimals: 0, min: 0, max: 10, group: 'vitals', warning: { max: 3 }, danger: { max: 6 } },
];
