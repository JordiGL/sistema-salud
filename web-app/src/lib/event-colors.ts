import type { CustomOptions } from '@/lib/api';
import { EVENT_TYPES } from '@/lib/options';

/** Los colores de serie de cada tipo de evento (los de `--event-*` de globals.css). */
export const DEFAULT_EVENT_COLORS: Record<(typeof EVENT_TYPES)[number], { light: string; dark: string }> = {
  CHEMOTHERAPY: { light: '#9324f5', dark: '#a76df8' },
  DOCTOR_VISIT: { light: '#274eb2', dark: '#2162d2' },
  BLOOD_TEST: { light: '#8c007a', dark: '#b42a9d' },
  IMAGING: { light: '#0099bf', dark: '#14a5c5' },
  MEDICATION_CHANGE: { light: '#258039', dark: '#258047' },
  SYMPTOM_FLARE: { light: '#803900', dark: '#cc3d00' },
  HOSPITALIZATION: { light: '#d1617d', dark: '#ff337e' },
  OTHER: { light: '#b38f00', dark: '#b38f00' },
};

const HEX = /^#[0-9a-f]{6}$/i;
const OWN_ID = /^custom:[0-9a-f]{1,16}$/;

/** Nombre de la variable CSS del color de un tipo de evento. */
export const eventColorVar = (type: string) => `--event-${type.replace(':', '-')}`;

/**
 * Las variables CSS con los colores que ha elegido el perfil, una por tema: sobre las de
 * globals.css (más específico) para los de serie, y nuevas para los propios.
 */
export function eventColorCss({ event, eventColors }: Pick<CustomOptions, 'event' | 'eventColors'>): string {
  const light: string[] = [];
  const dark: string[] = [];
  for (const [type, colors] of Object.entries(eventColors)) {
    if (!(EVENT_TYPES as readonly string[]).includes(type) || !HEX.test(colors.light) || !HEX.test(colors.dark)) continue;
    light.push(`${eventColorVar(type)}:${colors.light}`);
    dark.push(`${eventColorVar(type)}:${colors.dark}`);
  }
  for (const option of event) {
    if (!OWN_ID.test(option.id) || !option.color || !HEX.test(option.color)) continue;
    light.push(`${eventColorVar(option.id)}:${option.color}`);
    // Sin color propio para el oscuro, el mismo en los dos.
    dark.push(`${eventColorVar(option.id)}:${option.darkColor && HEX.test(option.darkColor) ? option.darkColor : option.color}`);
  }
  if (light.length === 0) return '';
  return `html:root{${light.join(';')}}html.dark{${dark.join(';')}}`;
}
