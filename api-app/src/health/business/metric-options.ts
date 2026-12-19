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

/**
 * Cómo se guarda una opción en un registro: la clave de serie (`home`, `CHEMOTHERAPY`…) o
 * `custom:<id>` si es una propia del perfil (MEJORAS-25). Si existe de verdad lo comprueba el
 * servicio, que conoce las opciones del perfil.
 */
export const OPTION_VALUE = /^(?:[A-Za-z_]{1,40}|custom:[0-9a-f]{8})$/;

/** Orígenes que puede indicar una cuenta ("device" es de las bases). */
export const SESSION_SOURCES = ['manual', 'bluetooth'] as const;
