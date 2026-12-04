import type { Tone } from './tone';

export type Theme = 'light' | 'dark';

/** Lo que se elige en Ajustes: un tema fijo o seguir al del dispositivo. */
export type ThemePreference = Theme | 'system';

export const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

/** Valor de la cookie `theme`; si falta o no se reconoce, automático. */
export const toThemePreference = (value?: string): ThemePreference =>
  value === 'light' || value === 'dark' ? value : 'system';

/**
 * Con el tema automático el servidor no sabe cuál toca: este script lo pone antes de
 * pintar, para que no parpadee.
 */
export const SYSTEM_THEME_SCRIPT = `try{var d=matchMedia('${SYSTEM_DARK_QUERY}').matches,r=document.documentElement;r.classList.add(d?'dark':'light');r.style.colorScheme=d?'dark':'light'}catch(e){}`;

/** Color de la barra del sistema según el tono y el tema: el de la cabecera (--card). */
export const THEME_COLORS: Record<Tone, Record<Theme, string>> = {
  blue: { light: '#ffffff', dark: '#121c30' },
  gray: { light: '#f5f5f7', dark: '#18181b' },
  green: { light: '#f1f9f4', dark: '#121c19' },
};
