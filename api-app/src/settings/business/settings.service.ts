import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { SettingsRepository } from '../persistence/settings.repository.js';
import {
  DEFAULT_THRESHOLDS,
  ThresholdConfig,
  parseThresholds,
} from './thresholds.js';
import { DEFAULT_MEASURES, parseMeasures, type Measure } from './measures.js';

const THRESHOLDS_KEY = 'clinical_thresholds';
const MEASURES_KEY = 'measures';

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
  async getMeasures(profileId: string): Promise<Measure[]> {
    const stored = await this.repository.getValue(profileId, MEASURES_KEY);
    if (stored === null) return DEFAULT_MEASURES;
    try {
      return parseMeasures(stored);
    } catch {
      return DEFAULT_MEASURES;
    }
  }

  /** Las elige el propietario. Desactivar una no borra sus mediciones. */
  async updateMeasures(
    profileId: string,
    isOwner: boolean,
    input: unknown,
  ): Promise<Measure[]> {
    if (!isOwner) throw new ForbiddenException('OWNER_ONLY');
    const measures = parseMeasures(input);
    await this.repository.setValue(profileId, MEASURES_KEY, measures);
    return measures;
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
