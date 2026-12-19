// Medidas de serie nuevas (MEJORAS-25, fase 2). Sin dependencias: la web tiene una copia en
// web-app/src/lib/extra-measures.ts y un test comprueba que coinciden. Sus valores van en la
// columna JSON `values` del registro, no en columnas propias.

/** Límites de una medida: fuera de aviso o alerta si es menor que `min` o mayor que `max`. */
export interface ExtraRange {
  min: number | null;
  max: number | null;
}

export interface ExtraLevels {
  warning: ExtraRange;
  danger: ExtraRange;
}

export interface ExtraMeasureInfo {
  unit: string;
  decimals: number;
  /** Valores posibles al apuntar (fuera de ellos, es un error de teclado). */
  min: number;
  max: number;
  /** Umbrales por defecto: orientativos, los fija cada uno con su médico. */
  thresholds: ExtraLevels;
}

const none: ExtraRange = { min: null, max: null };

export const EXTRA_MEASURES = {
  glucose: {
    unit: 'mg/dL',
    decimals: 0,
    min: 10,
    max: 1000,
    thresholds: {
      warning: { min: 70, max: 180 },
      danger: { min: 54, max: 250 },
    },
  },
  hba1c: {
    unit: '%',
    decimals: 1,
    min: 2,
    max: 20,
    thresholds: {
      warning: { min: null, max: 5.6 },
      danger: { min: null, max: 6.4 },
    },
  },
  temperature: {
    unit: '°C',
    decimals: 1,
    min: 30,
    max: 45,
    thresholds: {
      warning: { min: 35.5, max: 37.4 },
      danger: { min: 35, max: 38.4 },
    },
  },
  bodyFat: {
    unit: '%',
    decimals: 1,
    min: 1,
    max: 80,
    thresholds: { warning: none, danger: none },
  },
  muscleMass: {
    unit: 'kg',
    decimals: 1,
    min: 1,
    max: 200,
    thresholds: { warning: none, danger: none },
  },
  bodyWater: {
    unit: 'kg',
    decimals: 1,
    min: 1,
    max: 200,
    thresholds: { warning: none, danger: none },
  },
  basalMetabolism: {
    unit: 'kcal',
    decimals: 0,
    min: 300,
    max: 5000,
    thresholds: { warning: none, danger: none },
  },
} as const satisfies Record<string, ExtraMeasureInfo>;

export type ExtraMeasure = keyof typeof EXTRA_MEASURES;
export const EXTRA_KEYS = Object.keys(EXTRA_MEASURES) as ExtraMeasure[];

export const isExtraMeasure = (value: unknown): value is ExtraMeasure =>
  typeof value === 'string' && value in EXTRA_MEASURES;

/** Valores de un registro de las medidas nuevas: `{ glucose: 104 }`. */
export type ExtraValues = Partial<Record<ExtraMeasure, number>>;
