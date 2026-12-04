/** Colores de acción de Ajustes → Apariencia, ordenados por tono y con los grises al final (estilos en app/accents.css). */
export const ACCENTS = ['jade', 'petrol', 'blue', 'violet', 'plum', 'raspberry', 'slate', 'neutral'] as const;

export type Accent = (typeof ACCENTS)[number];

export const DEFAULT_ACCENT: Accent = 'blue';

/** Valor de la cookie `accent`; si falta o no se reconoce, el azul. */
export const toAccent = (value?: string): Accent => ACCENTS.find((accent) => accent === value) ?? DEFAULT_ACCENT;
