/** Tonos de las superficies de Ajustes → Apariencia (estilos en app/tones.css). */
export const TONES = ['blue', 'gray', 'green'] as const;

export type Tone = (typeof TONES)[number];

export const DEFAULT_TONE: Tone = 'blue';

/** Valor de la cookie `tone`; si falta o no se reconoce, el azulado. */
export const toTone = (value?: string): Tone => TONES.find((tone) => tone === value) ?? DEFAULT_TONE;
