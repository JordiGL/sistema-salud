import { BadRequestException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { cleanName } from './custom-options.js';

/** Plantilla de informe (MEJORAS-32): qué medidas marca la ventana «Informe» al elegirla. */
export interface ReportTemplate {
  id: string;
  name: string;
  measures: string[];
}

/** Clave de los ajustes del perfil. Guarda `{ [id]: { name, measures, createdAt } }`. */
export const TEMPLATES_KEY = 'report_templates';
export const MAX_TEMPLATES = 20;

const ID = /^[0-9a-f]{8}$/;

export const newTemplateId = () => randomBytes(4).toString('hex');

/** Una plantilla guardada, con su fecha: el orden de las claves de un JSON no se conserva. */
export type StoredTemplate = ReportTemplate & { createdAt: string };

/** Lo guardado, saneado y de la más antigua a la más nueva: lo que no encaja se descarta. */
export function parseTemplates(input: unknown): StoredTemplate[] {
  if (!input || typeof input !== 'object') return [];
  return Object.entries(input)
    .flatMap(([id, value]) => {
      const { name, measures, createdAt } = (value ?? {}) as Record<
        string,
        unknown
      >;
      if (!ID.test(id) || typeof name !== 'string') return [];
      if (!Array.isArray(measures)) return [];
      return [
        {
          id,
          name,
          measures: measures.filter((m) => typeof m === 'string'),
          createdAt: typeof createdAt === 'string' ? createdAt : '',
        },
      ];
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Nombre y medidas válidos y sin repetidos; al menos una. `known`: las que existen en el perfil. */
export function cleanTemplate(
  input: { name?: unknown; measures?: unknown },
  known: readonly string[],
): Pick<ReportTemplate, 'name' | 'measures'> {
  const name = cleanName(input.name);
  const { measures } = input;
  if (
    !Array.isArray(measures) ||
    measures.length === 0 ||
    !measures.every((m) => known.includes(m as string))
  ) {
    throw new BadRequestException('REPORT_MEASURES');
  }
  return { name, measures: known.filter((m) => measures.includes(m)) };
}
