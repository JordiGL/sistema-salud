import type { memorySettingsRepository } from '../../settings/persistence/memory-settings.repository.js';
import type { LabResultsToSave } from './lab-results.repository.js';
import type { memoryHealthRepository } from './memory-health.repository.js';

/**
 * Solo para tests: LabResultsRepository sobre los otros dos repositorios en memoria. Crea primero
 * el registro, que es lo que puede fallar (un id repetido): así tampoco guarda nada a medias.
 */
export function memoryLabResultsRepository(
  health: ReturnType<typeof memoryHealthRepository>,
  settings: ReturnType<typeof memorySettingsRepository>,
) {
  return {
    save: async (profileId: string, data: LabResultsToSave) => {
      const metric = await health.createMetric(profileId, data.metric);
      for (const row of data.createdMeasures) {
        await settings.createCustomMeasure(profileId, row);
      }
      for (const id of data.restoredMeasures) {
        await settings.updateCustomMeasure(profileId, id, { archived: false });
      }
      if (data.enabled) {
        await settings.setValue(
          profileId,
          data.enabled.key,
          data.enabled.value,
        );
      }
      const event = data.event
        ? await health.createEvent(profileId, data.event)
        : null;
      return { metric, event };
    },
  };
}
