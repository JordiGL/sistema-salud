import { Injectable, BadRequestException } from '@nestjs/common';
import { HealthRepository } from '../persistence/health.repository.js';
import { NotificationsService } from '../../notifications/business/notifications.service.js';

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
}

const RANGE_DAYS = { '7d': 7, '15d': 15, '30d': 30 } as const;

/** Desde cuándo pide el rango; sin fecha para 'all' o sin rango (todo). */
function rangeStart(range: HistoryFilters['range']): Date | undefined {
  if (!range || range === 'all') return undefined;
  const date = new Date();
  date.setDate(date.getDate() - RANGE_DAYS[range]);
  return date;
}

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
  ) {}

  async recordHealthData(data: CreateHealthData) {
    if (!hasAnyValue(data)) {
      throw new BadRequestException(NO_VALUES);
    }
    assertBloodPressureOrder(data.bloodPressure);

    // Reenvío de un registro que ya se guardó: se devuelve, sin duplicar ni volver a avisar.
    const { clientId, ...fields } = data;
    const existing = clientId && (await this.repository.findMetric(clientId));
    if (existing) return existing;

    const created = await this.repository.createMetric({
      ...fields,
      ...(clientId ? { id: clientId } : {}),
    });
    // Aviso a los dispositivos suscritos si el registro está fuera de rango.
    // Se espera antes de responder: en Vercel la función se detiene al responder.
    await this.notifications.notifyNewMetric(created, () =>
      this.repository.findAllMetrics(),
    );
    return created;
  }

  async getHistory({ range, context, location }: HistoryFilters) {
    return this.repository.findAllMetrics({
      startDate: rangeStart(range),
      context,
      location,
    });
  }

  async removeHealthData(id: string) {
    return this.repository.deleteMetric(id);
  }

  async updateHealthData(id: string, data: Partial<CreateHealthData>) {
    const { createdAt, ...rest } = data;
    assertBloodPressureOrder(rest.bloodPressure);
    await this.assertKeepsAValue(id, rest);
    return this.repository.updateMetric(id, {
      ...rest,
      ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
    });
  }

  /** Al editar no se puede dejar el registro sin ninguna medición. */
  private async assertKeepsAValue(
    id: string,
    changes: Partial<CreateHealthData>,
  ) {
    // Solo puede quedarse vacío si se está borrando algún valor (null).
    if (!VALUE_FIELDS.some((field) => changes[field] === null)) return;
    const current = await this.repository.findMetric(id);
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

  async recordEvent(data: CreateEventData) {
    const { clientId } = data;
    const existing = clientId && (await this.repository.findEvent(clientId));
    if (existing) return existing;

    const eventDate = data.date ? new Date(data.date) : new Date();
    return this.repository.createEvent({
      ...(clientId ? { id: clientId } : {}),
      type: data.type,
      notes: data.notes,
      date: eventDate,
    });
  }

  async getEvents({ range }: HistoryFilters) {
    return this.repository.findAllEvents({ startDate: rangeStart(range) });
  }

  async removeEvent(id: string) {
    return this.repository.deleteEvent(id);
  }

  async updateEvent(id: string, data: Partial<CreateEventData>) {
    const { date, ...rest } = data;
    return this.repository.updateEvent(id, {
      ...rest,
      ...(date ? { date: new Date(date) } : {}),
    });
  }
}
