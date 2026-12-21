import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { SettingsRepository } from '../persistence/settings.repository.js';
import {
  DEFAULT_THRESHOLDS,
  ThresholdConfig,
  parseThresholds,
} from './thresholds.js';
import {
  ALL_MEASURES,
  DEFAULT_MEASURES,
  MEASURES_KEY,
  parseMeasures,
  type ProfileMeasure,
} from './measures.js';
import {
  CUSTOM_MEASURE_PREFIX,
  MAX_CUSTOM_MEASURES,
  isCustomKey,
  newCustomMeasureId,
  parseCustomMeasure,
  parseCustomMeasureChanges,
  toCustomMeasure,
  type CustomMeasure,
  type CustomMeasureInput,
} from './custom-measures.js';
import type { CustomMeasureRow } from '../persistence/custom-measure-row.js';
import type { LabMeasuresPlan, LabResultInput } from './lab-measures.js';
import { EVENT_TYPES } from '../../health/business/metric-options.js';
import {
  MAX_PER_KIND,
  cleanColor,
  cleanEventColors,
  cleanName,
  newOptionId,
  parseCustomOptions,
  type CustomOption,
  type CustomOptions,
  type OptionKind,
} from './custom-options.js';

const THRESHOLDS_KEY = 'clinical_thresholds';
const OPTIONS_KEY = 'custom_options';
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** La fila de una medida propia nueva. */
const newMeasureRow = (data: CustomMeasureInput): CustomMeasureRow => ({
  id: newCustomMeasureId(),
  name: data.name,
  unit: data.unit,
  decimals: data.decimals,
  min: data.min,
  max: data.max,
  warningMin: data.warning.min,
  warningMax: data.warning.max,
  dangerMin: data.danger.min,
  dangerMax: data.danger.max,
  group: data.group,
  archived: false,
  alerts: { type: data.type, trend: { ...data.trend } },
});

@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(private readonly repository: SettingsRepository) {}

  /** Umbrales guardados del perfil, o los de por defecto si no hay o son inválidos. */
  async getThresholds(profileId: string): Promise<ThresholdConfig> {
    const stored = await this.repository.getValue(profileId, THRESHOLDS_KEY);
    if (stored === null) return DEFAULT_THRESHOLDS;
    try {
      return parseThresholds(stored);
    } catch (error) {
      this.logger.warn(
        `Umbrales guardados inválidos, se usan los de por defecto: ${String(error)}`,
      );
      return DEFAULT_THRESHOLDS;
    }
  }

  /** Medidas que lleva el perfil (todas si no se ha elegido). */
  async getMeasures(profileId: string): Promise<ProfileMeasure[]> {
    const stored = await this.repository.getValue(profileId, MEASURES_KEY);
    if (stored === null) return DEFAULT_MEASURES;
    try {
      // Una propia archivada o borrada deja de contar como activa.
      const own = (await this.getCustomMeasures(profileId)).filter(
        (m) => !m.archived,
      );
      const kept = (stored as unknown[]).filter(
        (m) => !isCustomKey(m) || own.some((o) => o.key === m),
      );
      return parseMeasures(kept, own);
    } catch {
      return DEFAULT_MEASURES;
    }
  }

  /** Las elige el propietario (lo comprueba AbilityGuard). Desactivar una no borra sus mediciones. */
  async updateMeasures(
    profileId: string,
    input: unknown,
  ): Promise<ProfileMeasure[]> {
    const own = await this.getCustomMeasures(profileId);
    const measures = parseMeasures(input, own);
    await this.repository.setValue(profileId, MEASURES_KEY, measures);
    return measures;
  }

  /** Medidas propias del perfil (archivadas incluidas: los registros antiguos las llevan). */
  async getCustomMeasures(profileId: string): Promise<CustomMeasure[]> {
    return (await this.repository.listCustomMeasures(profileId)).map(
      toCustomMeasure,
    );
  }

  /** Crea una medida propia y la activa en el perfil. */
  async addCustomMeasure(
    profileId: string,
    input: unknown,
  ): Promise<CustomMeasure> {
    const own = await this.getCustomMeasures(profileId);
    if (own.filter((m) => !m.archived).length >= MAX_CUSTOM_MEASURES) {
      throw new BadRequestException('MEASURE_LIMIT');
    }
    const data = parseCustomMeasure(input);
    if (own.some((m) => !m.archived && sameName(m.name, data.name))) {
      throw new BadRequestException('MEASURE_DUPLICATED');
    }
    const row = await this.repository.createCustomMeasure(
      profileId,
      newMeasureRow(data),
    );
    const created = toCustomMeasure(row);
    const enabled = await this.getMeasures(profileId);
    await this.repository.setValue(profileId, MEASURES_KEY, [
      ...enabled,
      created.key,
    ]);
    return created;
  }

  /**
   * Qué medidas hay que crear, recuperar o activar para guardar un análisis. No guarda nada: se
   * guarda junto al registro, o todo o nada. Activar una de serie (`canEnable`) es del propietario.
   */
  async planLabMeasures(
    profileId: string,
    results: readonly LabResultInput[],
    canEnable: boolean,
  ): Promise<LabMeasuresPlan> {
    const [own, enabled] = await Promise.all([
      this.getCustomMeasures(profileId),
      this.getMeasures(profileId),
    ]);
    const custom = own.map((m) => ({ ...m }));
    const created: CustomMeasureRow[] = [];
    const restored: string[] = [];
    const values = new Map<string, number>();
    for (const result of results) {
      let key: string;
      if ('measure' in result) {
        const data = parseCustomMeasure(result.measure);
        if (custom.some((m) => !m.archived && sameName(m.name, data.name))) {
          throw new BadRequestException('MEASURE_DUPLICATED');
        }
        const row = newMeasureRow(data);
        created.push(row);
        custom.push(toCustomMeasure(row));
        key = `${CUSTOM_MEASURE_PREFIX}${row.id}`;
      } else {
        key = result.key;
        const mine = custom.find((m) => m.key === key);
        if (mine?.archived) {
          // Mientras estaba archivada se ha podido crear otra con su nombre.
          if (custom.some((m) => !m.archived && sameName(m.name, mine.name))) {
            throw new BadRequestException('MEASURE_DUPLICATED');
          }
          mine.archived = false;
          restored.push(key.slice(CUSTOM_MEASURE_PREFIX.length));
        }
        if (!mine && !(ALL_MEASURES as readonly string[]).includes(key)) {
          throw new BadRequestException(`INVALID_VALUE: ${key}`);
        }
        if (!mine && !canEnable && !(enabled as string[]).includes(key)) {
          throw new ForbiddenException('OWNER_ONLY');
        }
      }
      if (values.has(key)) throw new BadRequestException('RESULT_REPEATED');
      values.set(key, result.value);
    }
    const grows = created.length + restored.length > 0;
    if (
      grows &&
      custom.filter((m) => !m.archived).length > MAX_CUSTOM_MEASURES
    ) {
      throw new BadRequestException('MEASURE_LIMIT');
    }
    const missing = [...values.keys()].filter(
      (key) => !(enabled as string[]).includes(key),
    ) as ProfileMeasure[];
    return {
      values: [...values],
      created,
      restored,
      enabled: missing.length ? [...enabled, ...missing] : null,
      custom,
    };
  }

  /** Cambia nombre, unidad, avisos, grupo o si está archivada (archivar no borra sus valores). */
  async updateCustomMeasure(
    profileId: string,
    key: string,
    input: unknown,
  ): Promise<CustomMeasure> {
    const own = await this.getCustomMeasures(profileId);
    const current = own.find((m) => m.key === key);
    if (!current) throw new NotFoundException('MEASURE_NOT_FOUND');
    const changes = parseCustomMeasureChanges(input);
    if (
      changes.name !== undefined &&
      own.some(
        (m) =>
          m !== current &&
          !m.archived &&
          sameName(m.name, changes.name as string),
      )
    ) {
      throw new BadRequestException('MEASURE_DUPLICATED');
    }
    const row = await this.repository.updateCustomMeasure(
      profileId,
      key.slice(CUSTOM_MEASURE_PREFIX.length),
      {
        ...(changes.name !== undefined ? { name: changes.name } : {}),
        ...(changes.unit !== undefined ? { unit: changes.unit } : {}),
        ...(changes.group !== undefined ? { group: changes.group } : {}),
        ...(changes.archived !== undefined
          ? { archived: changes.archived }
          : {}),
        ...(changes.warning
          ? { warningMin: changes.warning.min, warningMax: changes.warning.max }
          : {}),
        ...(changes.danger
          ? { dangerMin: changes.danger.min, dangerMax: changes.danger.max }
          : {}),
        ...(changes.type !== undefined || changes.trend
          ? {
              alerts: {
                type: changes.type !== undefined ? changes.type : current.type,
                trend: { ...(changes.trend ?? current.trend) },
              },
            }
          : {}),
      },
    );
    if (!row) throw new NotFoundException('MEASURE_NOT_FOUND');
    return toCustomMeasure(row);
  }

  /** Tipos de evento, contextos y lugares propios del perfil (archivados incluidos). */
  async getCustomOptions(profileId: string): Promise<CustomOptions> {
    return parseCustomOptions(
      await this.repository.getValue(profileId, OPTIONS_KEY),
    );
  }

  async addCustomOption(
    profileId: string,
    kind: OptionKind,
    input: { name?: unknown; color?: unknown; darkColor?: unknown },
  ): Promise<CustomOption> {
    const options = await this.getCustomOptions(profileId);
    const name = cleanName(input.name);
    const active = options[kind].filter((o) => !o.archived);
    if (active.length >= MAX_PER_KIND) {
      throw new BadRequestException('OPTION_LIMIT');
    }
    if (active.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
      throw new BadRequestException('OPTION_DUPLICATED');
    }
    const color = cleanColor(kind, input.color);
    const darkColor = cleanColor(kind, input.darkColor);
    const option: CustomOption = {
      id: newOptionId(),
      name,
      ...(color ? { color } : {}),
      ...(darkColor ? { darkColor } : {}),
      archived: false,
    };
    options[kind].push(option);
    await this.repository.setValue(profileId, OPTIONS_KEY, options);
    return option;
  }

  /** Color propio (claro y oscuro) de un tipo de evento de serie. */
  async setEventColors(
    profileId: string,
    type: string,
    input: unknown,
  ): Promise<CustomOptions> {
    if (!(EVENT_TYPES as readonly string[]).includes(type)) {
      throw new NotFoundException('OPTION_NOT_FOUND');
    }
    const options = await this.getCustomOptions(profileId);
    options.eventColors[type] = cleanEventColors(input);
    await this.repository.setValue(profileId, OPTIONS_KEY, options);
    return options;
  }

  /** Vuelve al color de serie. */
  async resetEventColors(
    profileId: string,
    type: string,
  ): Promise<CustomOptions> {
    const options = await this.getCustomOptions(profileId);
    delete options.eventColors[type];
    await this.repository.setValue(profileId, OPTIONS_KEY, options);
    return options;
  }

  /** Cambia nombre, color o si está archivada (archivar no borra: los registros la conservan). */
  async updateCustomOption(
    profileId: string,
    kind: OptionKind,
    id: string,
    input: {
      name?: unknown;
      color?: unknown;
      darkColor?: unknown;
      archived?: unknown;
    },
  ): Promise<CustomOption> {
    const options = await this.getCustomOptions(profileId);
    const option = options[kind].find((o) => o.id === id);
    if (!option) throw new NotFoundException('OPTION_NOT_FOUND');
    if (input.name !== undefined) {
      const name = cleanName(input.name);
      if (
        options[kind].some(
          (o) =>
            o !== option &&
            !o.archived &&
            o.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        throw new BadRequestException('OPTION_DUPLICATED');
      }
      option.name = name;
    }
    if (input.color !== undefined) {
      const color = cleanColor(kind, input.color);
      if (color) option.color = color;
      else delete option.color;
    }
    if (input.darkColor !== undefined) {
      const darkColor = cleanColor(kind, input.darkColor);
      if (darkColor) option.darkColor = darkColor;
      else delete option.darkColor;
    }
    if (input.archived !== undefined) {
      if (typeof input.archived !== 'boolean') {
        throw new BadRequestException('OPTION_ARCHIVED_INVALID');
      }
      if (
        !input.archived &&
        option.archived &&
        options[kind].filter((o) => !o.archived).length >= MAX_PER_KIND
      ) {
        throw new BadRequestException('OPTION_LIMIT');
      }
      option.archived = input.archived;
    }
    await this.repository.setValue(profileId, OPTIONS_KEY, options);
    return option;
  }

  /** Fecha del último guardado de los umbrales (null si nunca se han guardado). */
  async getThresholdsUpdatedAt(
    profileId: string,
  ): Promise<{ updatedAt: string | null }> {
    const date = await this.repository.getUpdatedAt(profileId, THRESHOLDS_KEY);
    return { updatedAt: date?.toISOString() ?? null };
  }

  async updateThresholds(
    profileId: string,
    input: unknown,
  ): Promise<ThresholdConfig> {
    const config = parseThresholds(input);
    await this.repository.setValue(profileId, THRESHOLDS_KEY, config);
    return config;
  }
}
