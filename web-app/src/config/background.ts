/** Fondos que se pueden elegir en Ajustes → Apariencia (estilos en app/backgrounds.css). */
export const BACKGROUNDS = ['aurora', 'grid', 'auroraGrid', 'spotlight', 'graph', 'sunset', 'honeycomb', 'sunsetHoneycomb'] as const;

export type Background = (typeof BACKGROUNDS)[number];

export const DEFAULT_BACKGROUND: Background = 'auroraGrid';

/** Valor de la cookie `background`; si falta o no se reconoce, el fondo por defecto. */
export const toBackground = (value?: string): Background =>
  BACKGROUNDS.find((background) => background === value) ?? DEFAULT_BACKGROUND;
