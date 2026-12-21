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

/**
 * Tipos que ya no se ofrecen: con tipos propios, «Otro» no hace falta. Los eventos que ya lo
 * llevan lo conservan (se ve su nombre y color y se pueden filtrar), pero no se elige.
 */
export const RETIRED_EVENT_TYPES: readonly string[] = ['OTHER'];

/** Los tipos de serie que se pueden elegir. */
export const OFFERED_EVENT_TYPES = EVENT_TYPES.filter((type) => !RETIRED_EVENT_TYPES.includes(type));
