import { BadRequestException, Injectable } from '@nestjs/common';
import { NotificationsService } from '../../notifications/business/notifications.service.js';
import type { CustomMeasure } from '../../settings/business/custom-measures.js';
import { parseValues } from '../../settings/business/extra-values.js';
import type { LabResultInput } from '../../settings/business/lab-measures.js';
import { MEASURES_KEY } from '../../settings/business/measures.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import { HealthRepository } from '../persistence/health.repository.js';
import { LabResultsRepository } from '../persistence/lab-results.repository.js';

export interface LabResultsData {
  /** Cuándo se tomó la muestra. */
  takenAt: string;
  results: LabResultInput[];
  /** Apuntar también el evento «Analítica», si ese día no hay ya uno. */
  event: boolean;
  clientId?: string;
}

/** Origen de estos registros: leídos de un documento. Solo lo pone esta ruta. */
const SOURCE = 'document';
const EVENT_TYPE = 'BLOOD_TEST';
const DAY_MS = 86_400_000;
/** El reloj del dispositivo puede ir unos minutos adelantado. */
const CLOCK_SLACK_MS = 10 * 60_000;

/** AAAA-MM-DD en la hora de la app. */
const dayOf = (date: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(date);

/**
 * Guarda los resultados de un análisis ya repasados (MEJORAS-29): medidas nuevas, registro y
 * evento, todo o nada. El PDF no llega aquí: se lee en el dispositivo.
 */
@Injectable()
export class LabResultsService {
  constructor(
    private readonly health: HealthRepository,
    private readonly repository: LabResultsRepository,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
  ) {}

  async record(
    profileId: string,
    data: LabResultsData,
    who: { id: string; canEnableMeasures: boolean },
  ) {
    const { clientId } = data;
    const takenAt = new Date(data.takenAt);
    if (+takenAt > Date.now() + CLOCK_SLACK_MS) {
      throw new BadRequestException('DATE_IN_FUTURE');
    }
    // Reenvío de uno que ya se guardó: se devuelve, sin duplicar ni volver a avisar.
    const existing =
      clientId && (await this.health.findMetric(profileId, clientId));
    if (existing) {
      const custom = await this.settings.getCustomMeasures(profileId);
      return { metric: existing, event: null, customMeasures: custom };
    }

    const plan = await this.settings.planLabMeasures(
      profileId,
      data.results,
      who.canEnableMeasures,
    );
    const metric = {
      ...this.columns(plan.values, plan.custom),
      ...(clientId ? { id: clientId } : {}),
      createdAt: takenAt,
      source: SOURCE,
      createdById: who.id,
    };
    const addEvent = data.event && !(await this.hasEvent(profileId, takenAt));
    const saved = await this.repository.save(profileId, {
      createdMeasures: plan.created,
      restoredMeasures: plan.restored,
      enabled: plan.enabled && { key: MEASURES_KEY, value: plan.enabled },
      metric,
      event: addEvent
        ? { type: EVENT_TYPE, date: takenAt, createdById: who.id }
        : null,
    });
    // Se espera antes de responder: en Vercel la función se detiene al responder.
    await this.notifications.notifyNewMetric(profileId, saved.metric, () =>
      this.health.findAllMetrics(profileId),
    );
    return { ...saved, customMeasures: plan.custom };
  }

  /** El CA-125 tiene su columna; los demás van en `values`, dentro de los límites de su medida. */
  private columns(values: [string, number][], custom: CustomMeasure[]) {
    const ca125 = values.find(([key]) => key === 'ca125')?.[1];
    if (ca125 !== undefined && ca125 < 0) {
      throw new BadRequestException('VALUE_OUT_OF_RANGE: ca125');
    }
    const rest = values.filter(([key]) => key !== 'ca125');
    return {
      ...(ca125 !== undefined ? { ca125 } : {}),
      ...(rest.length
        ? {
            values: parseValues(
              Object.fromEntries(rest),
              false,
              custom,
            ) as Record<string, number>,
          }
        : {}),
    };
  }

  private async hasEvent(profileId: string, takenAt: Date): Promise<boolean> {
    const near = await this.health.findAllEvents(profileId, {
      startDate: new Date(+takenAt - DAY_MS),
      endDate: new Date(+takenAt + DAY_MS),
    });
    return near.some(
      (event) =>
        event.type === EVENT_TYPE && dayOf(event.date) === dayOf(takenAt),
    );
  }
}
