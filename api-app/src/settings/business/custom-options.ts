import { BadRequestException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  CONTEXT_KEYS,
  EVENT_TYPES,
  LOCATION_KEYS,
} from '../../health/business/metric-options.js';

/** Listas a las que el usuario puede añadir las suyas (MEJORAS-25, punto 4). */
export const OPTION_KINDS = ['event', 'context', 'location'] as const;
export type OptionKind = (typeof OPTION_KINDS)[number];

export interface CustomOption {
  /** `custom:<id>` es lo que se guarda en los registros. */
  id: string;
  name: string;
  /** Solo los tipos de evento tienen color (#rrggbb): este es el del tema claro. */
  color?: string;
  /** El del tema oscuro; sin él, se usa el mismo en los dos. */
  darkColor?: string;
  archived: boolean;
}

/** Colores elegidos para un tipo de evento de serie, uno por tema. */
export interface EventColors {
  light: string;
  dark: string;
}

export type CustomOptions = Record<OptionKind, CustomOption[]> & {
  /** Los tipos de evento de serie cuyo color ha cambiado el usuario. */
  eventColors: Record<string, EventColors>;
};

export const EMPTY_OPTIONS: CustomOptions = {
  event: [],
  context: [],
  location: [],
  eventColors: {},
};

export const MAX_PER_KIND = 30;
export const MAX_NAME = 40;
const COLOR = /^#[0-9a-fA-F]{6}$/;
export const CUSTOM_PREFIX = 'custom:';

const BUILT_IN: Record<OptionKind, readonly string[]> = {
  event: EVENT_TYPES,
  context: CONTEXT_KEYS,
  location: LOCATION_KEYS,
};

export const isOptionKind = (value: string): value is OptionKind =>
  (OPTION_KINDS as readonly string[]).includes(value);

/** Lo guardado, saneado: lo que no encaja se descarta (nunca rompe una lectura). */
export function parseCustomOptions(input: unknown): CustomOptions {
  const result: CustomOptions = {
    event: [],
    context: [],
    location: [],
    eventColors: {},
  };
  if (!input || typeof input !== 'object') return result;
  const colors = (input as Record<string, unknown>).eventColors;
  if (colors && typeof colors === 'object') {
    for (const type of EVENT_TYPES) {
      const { light, dark } = ((colors as Record<string, unknown>)[type] ??
        {}) as Record<string, unknown>;
      if (
        typeof light === 'string' &&
        COLOR.test(light) &&
        typeof dark === 'string' &&
        COLOR.test(dark)
      ) {
        result.eventColors[type] = { light, dark };
      }
    }
  }
  for (const kind of OPTION_KINDS) {
    const list = (input as Record<string, unknown>)[kind];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const { id, name, color, darkColor, archived } = (item ?? {}) as Record<
        string,
        unknown
      >;
      if (typeof id !== 'string' || typeof name !== 'string') continue;
      result[kind].push({
        id,
        name,
        ...(typeof color === 'string' && COLOR.test(color) ? { color } : {}),
        ...(typeof darkColor === 'string' && COLOR.test(darkColor)
          ? { darkColor }
          : {}),
        archived: archived === true,
      });
    }
  }
  return result;
}

export function cleanName(input: unknown): string {
  const name =
    typeof input === 'string' ? input.trim().replace(/\s+/g, ' ') : '';
  if (!name) throw new BadRequestException('OPTION_NAME_REQUIRED');
  if (name.length > MAX_NAME) throw new BadRequestException('OPTION_NAME_LONG');
  return name;
}

export function cleanColor(kind: OptionKind, input: unknown) {
  if (input === undefined || input === null || input === '') return undefined;
  if (kind !== 'event' || typeof input !== 'string' || !COLOR.test(input)) {
    throw new BadRequestException('OPTION_COLOR_INVALID');
  }
  return input.toLowerCase();
}

/** Los dos colores de un tipo de serie: los dos obligatorios. */
export function cleanEventColors(input: unknown): EventColors {
  const { light, dark } = (input ?? {}) as Record<string, unknown>;
  const clean = (value: unknown) => {
    if (typeof value !== 'string' || !COLOR.test(value)) {
      throw new BadRequestException('OPTION_COLOR_INVALID');
    }
    return value.toLowerCase();
  };
  return { light: clean(light), dark: clean(dark) };
}

export function newOptionId(): string {
  return `${CUSTOM_PREFIX}${randomBytes(4).toString('hex')}`;
}

/**
 * ¿Vale este valor guardado en un registro? De serie, o una propia del perfil (también si
 * está archivada: los registros antiguos la siguen llevando).
 */
export function isKnownOption(
  kind: OptionKind,
  value: string,
  custom: CustomOptions,
): boolean {
  return (
    BUILT_IN[kind].includes(value) || custom[kind].some((o) => o.id === value)
  );
}
