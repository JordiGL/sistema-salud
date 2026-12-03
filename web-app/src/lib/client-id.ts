/**
 * Identificador de un registro nuevo, generado en el dispositivo. Si hay que reenviarlo (la API
 * lo guardó pero la respuesta no llegó), la API lo reconoce y no lo guarda dos veces.
 * `randomUUID` solo existe en páginas seguras (https o localhost); sin él, no se envía.
 */
export const newClientId = (): string | undefined => globalThis.crypto?.randomUUID?.();
