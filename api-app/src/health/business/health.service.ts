import { Injectable, BadRequestException } from '@nestjs/common';
import { HealthRepository } from '../persistence/health.repository.js';
import { NotificationsService } from '../../notifications/business/notifications.service.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import { disabledWithValue } from '../../settings/business/measures.js';

export interface CreateHealthData {
  bloodPressure?: string;
  pulse?: number;
  spo2?: number;
  weight?: number;
  ca125?: number;
  measurementContext?: string;
  weightLocation?: string;
  notes?: string;
  createdAt?: string;
  clientId?: string;
  source?: string;
  sourceName?: string;
}

export interface CreateEventData {
  type: string;
  notes?: string;
  date?: Date | string;
  clientId?: string;
}

export interface HistoryFilters {
  range?: '7d' | '15d' | '30d' | 'all';
  context?: string;
  location?: string;
  /** Días de mediciones de una base que se quieren; sin indicar, todas. */
  deviceDays?: number;
}

const RANGE_DAYS = { '7d': 7, '15d': 15, '30d': 30 } as const;

/** Desde cuándo pide el rango; sin fecha para 'all' o sin rango (todo). */
function rangeStart(range: HistoryFilters['range']): Date | undefined {
  if (!range || range === 'all') return undefined;
  const date = new Date();
  date.setDate(date.getDate() - RANGE_DAYS[range]);
  return date;
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

/** La sistólica (primera cifra) no puede ser menor que la diastólica. */
function assertBloodPressureOrder(bloodPressure?: string | null) {
  if (!bloodPressure) return;
  const parts = bloodPressure.split('/');
  if (parts.length !== 2) return;
  const sys = Number(parts[0]);
  const dia = Number(parts[1]);
  if (!isNaN(sys) && !isNaN(dia) && sys < dia) {
    throw new BadRequestException(
      'Systolic blood pressure must be greater than diastolic.',
    );
  }
}

const VALUE_FIELDS = [
  'bloodPressure',
  'pulse',
  'spo2',
  'weight',
  'ca125',
] as const;

/** true si el registro tiene al menos una medición. */
function hasAnyValue(
  data: Partial<Record<(typeof VALUE_FIELDS)[number], unknown>>,
) {
  return VALUE_FIELDS.some((field) => (data[field] ?? '') !== '');
}

const NO_VALUES = 'Indica al menos una medición.';

@Injectable()
export class HealthService {
  constructor(
    private readonly repository: HealthRepository,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  /** Las medidas que el perfil no lleva no se guardan (nadie las vería): 400. */
  private async assertMeasuresEnabled(
    profileId: string,
    data: Partial<CreateHealthData>,
  ) {
    const disabled = disabledWithValue(
      data,
      await this.settings.getMeasures(profileId),
    );
    if (disabled.length) {
      throw new BadRequestException(`MEASURE_DISABLED: ${disabled.join(', ')}`);
    }
  }

  // Todas las operaciones son sobre un perfil (ProfileAccessGuard ya ha comprobado el acceso).

  async recordHealthData(
    profileId: string,
    data: CreateHealthData,
    authorId?: string,
  ) {
    if (!hasAnyValue(data)) {
      throw new BadRequestException(NO_VALUES);
    }
    assertBloodPressureOrder(data.bloodPressure);
    await this.assertMeasuresEnabled(profileId, data);

    // Reenvío de un registro que ya se guardó: se devuelve, sin duplicar ni volver a avisar.
    // Si el id ya existe en otro perfil, la base de datos lo rechaza (409).
    const { clientId, source, sourceName, ...fields } = data;
    const existing =
      clientId && (await this.repository.findMetric(profileId, clientId));
    if (existing) return existing;

    const created = await this.repository.createMetric(profileId, {
      ...fields,
      ...(clientId ? { id: clientId } : {}),
      ...(source === 'bluetooth' ? { source, sourceName } : {}),
      // Siempre la cuenta de la sesión, nunca lo que diga la petición.
      createdById: authorId ?? null,
    });
    // Aviso a los dispositivos suscritos si el registro está fuera de rango.
    // Se espera antes de responder: en Vercel la función se detiene al responder.
    await this.notifications.notifyNewMetric(profileId, created, () =>
      this.repository.findAllMetrics(profileId),
    );
    return created;
  }

  async getHistory(
    profileId: string,
    { range, context, location, deviceDays }: HistoryFilters,
  ) {
    return this.repository.findAllMetrics(profileId, {
      startDate: rangeStart(range),
      context,
      location,
      ...(deviceDays ? { deviceSince: daysAgo(deviceDays) } : {}),
    });
  }

  /** Mediciones de una base que no entran al pedir solo los últimos `days` días. */
  async countOlderDeviceMetrics(profileId: string, days: number) {
    const count = await this.repository.countDeviceMetricsBefore(
      profileId,
      daysAgo(days),
    );
    return { count };
  }

  async removeHealthData(profileId: string, id: string) {
    return this.repository.deleteMetric(profileId, id);
  }

  async updateHealthData(
    profileId: string,
    id: string,
    data: Partial<CreateHealthData>,
  ) {
    // El origen no se cambia desde fuera: lo decide lo que se edite.
    const { createdAt, ...rest } = data;
    delete rest.source;
    delete rest.sourceName;
    assertBloodPressureOrder(rest.bloodPressure);
    await this.assertMeasuresEnabled(profileId, rest);
    await this.assertKeepsAValue(profileId, id, rest);
    return this.repository.updateMetric(profileId, id, {
      ...rest,
      ...(await this.manualIfValueChanged(profileId, id, rest)),
      ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
    });
  }

  /** Si se corrige un valor medido con un aparato, la medición pasa a ser manual. */
  private async manualIfValueChanged(
    profileId: string,
    id: string,
    changes: Partial<CreateHealthData>,
  ) {
    if (VALUE_FIELDS.every((field) => changes[field] === undefined)) return {};
    const current = await this.repository.findMetric(profileId, id);
    if (!current || (current.source ?? 'manual') === 'manual') return {};
    const changed = VALUE_FIELDS.some(
      (field) =>
        changes[field] !== undefined && changes[field] !== current[field],
    );
    return changed ? { source: 'manual', sourceName: null } : {};
  }

  /** Al editar no se puede dejar el registro sin ninguna medición. */
  private async assertKeepsAValue(
    profileId: string,
    id: string,
    changes: Partial<CreateHealthData>,
  ) {
    // Solo puede quedarse vacío si se está borrando algún valor (null).
    if (!VALUE_FIELDS.some((field) => changes[field] === null)) return;
    const current = await this.repository.findMetric(profileId, id);
    // Si no existe, la actualización responderá 404.
    if (!current) return;
    // Un campo que no llega (undefined) conserva el valor guardado.
    const result = Object.fromEntries(
      VALUE_FIELDS.map((field) => [
        field,
        changes[field] === undefined ? current[field] : changes[field],
      ]),
    );
    if (!hasAnyValue(result)) throw new BadRequestException(NO_VALUES);
  }

  // --- HEALTH EVENTS ---

  async recordEvent(
    profileId: string,
    data: CreateEventData,
    authorId?: string,
  ) {
    const { clientId } = data;
    const existing =
      clientId && (await this.repository.findEvent(profileId, clientId));
    if (existing) return existing;

    const eventDate = data.date ? new Date(data.date) : new Date();
    return this.repository.createEvent(profileId, {
      ...(clientId ? { id: clientId } : {}),
      createdById: authorId ?? null,
      type: data.type,
      notes: data.notes,
      date: eventDate,
    });
  }

  async getEvents(profileId: string, { range }: HistoryFilters) {
    return this.repository.findAllEvents(profileId, {
      startDate: rangeStart(range),
    });
  }

  async removeEvent(profileId: string, id: string) {
    return this.repository.deleteEvent(profileId, id);
  }

  async updateEvent(
    profileId: string,
    id: string,
    data: Partial<CreateEventData>,
  ) {
    const { date, ...rest } = data;
    return this.repository.updateEvent(profileId, id, {
      ...rest,
      ...(date ? { date: new Date(date) } : {}),
    });
  }
}
