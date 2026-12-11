import { Injectable, Logger } from '@nestjs/common';
import { SettingsRepository } from '../persistence/settings.repository.js';
import {
  DEFAULT_THRESHOLDS,
  ThresholdConfig,
  parseThresholds,
} from './thresholds.js';

const THRESHOLDS_KEY = 'clinical_thresholds';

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
