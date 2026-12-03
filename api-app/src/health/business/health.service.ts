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
}

export interface CreateEventData {
  type: string;
  notes?: string;
  date?: Date | string;
}

export interface HistoryFilters {
  range?: '7d' | '30d' | 'all';
  context?: string;
  location?: string;
}

const RANGE_DAYS = { '7d': 7, '30d': 30 } as const;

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

@Injectable()
export class HealthService {
  constructor(
    private readonly repository: HealthRepository,
    private readonly notifications: NotificationsService,
  ) {}

  async recordHealthData(data: CreateHealthData) {
    const hasValue = [
      data.bloodPressure,
      data.pulse,
      data.spo2,
      data.weight,
      data.ca125,
    ].some((v) => v !== undefined && v !== null && v !== '');
    if (!hasValue) {
      throw new BadRequestException('Indica al menos una medición.');
    }
    assertBloodPressureOrder(data.bloodPressure);

    const created = await this.repository.createMetric(data);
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
    return this.repository.updateMetric(id, {
      ...rest,
      ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
    });
  }

  // --- HEALTH EVENTS ---

  async recordEvent(data: CreateEventData) {
    const eventDate = data.date ? new Date(data.date) : new Date();
    return this.repository.createEvent({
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
