/** Opción de un desplegable: clave guardada en la base de datos y texto por defecto. */
export interface SelectOption {
  key: string;
  value: string;
}

export const CONTEXT_KEYS = ['exercise', 'drainage', 'chemo', 'stress'] as const;
export const LOCATION_KEYS = ['home', 'pharmacy', 'cap', 'ico', 'other'] as const;

// El texto se traduce con ContextOptions.* / LocationOptions.*; "value" es solo la alternativa.
export const CONTEXT_OPTIONS: SelectOption[] = [
  { key: 'exercise', value: 'Post-Ejercicio' },
  { key: 'drainage', value: 'Post-Drenaje' },
  { key: 'chemo', value: 'Post-Quimioterapia' },
  { key: 'stress', value: 'Momento de estrés' },
];

export const LOCATION_OPTIONS: SelectOption[] = [
  { key: 'home', value: 'Casa' },
  { key: 'pharmacy', value: 'Farmacia' },
  { key: 'cap', value: 'CAP' },
  { key: 'ico', value: 'ICO' },
  { key: 'other', value: 'Otro' },
];

/** Tipos de evento (se traducen con HealthEvents.types.*). */
export const EVENT_TYPES = [
  'CHEMOTHERAPY',
  'DOCTOR_VISIT',
  'BLOOD_TEST',
  'IMAGING',
  'MEDICATION_CHANGE',
  'SYMPTOM_FLARE',
  'HOSPITALIZATION',
  'OTHER',
] as const;
