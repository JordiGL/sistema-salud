// Claves de contexto y lugar que acepta la API (las mismas que envía la web).
// Sin dependencias: la web lo importa en un test para comprobar que coinciden.
export const CONTEXT_KEYS = ['exercise', 'drainage', 'chemo', 'stress'];
export const LOCATION_KEYS = ['home', 'pharmacy', 'cap', 'ico', 'other'];
// Tipos de evento (los mismos que ofrece la web).
export const EVENT_TYPES = [
  'CHEMOTHERAPY',
  'DOCTOR_VISIT',
  'BLOOD_TEST',
  'IMAGING',
  'MEDICATION_CHANGE',
  'SYMPTOM_FLARE',
  'HOSPITALIZATION',
  'OTHER',
];

/** Orígenes que puede indicar una cuenta ("device" es de las bases). */
export const SESSION_SOURCES = ['manual', 'bluetooth'] as const;
