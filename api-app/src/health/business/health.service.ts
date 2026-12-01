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

// DTO para los filtros que vendrán del Controller
export interface GetHistoryDto {
  range?: '7d' | '30d' | 'all';
  context?: string;
  location?: string;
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
    // Validaciones de negocio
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

  // MODIFICADO: Lógica de negocio para calcular fechas
  async getHistory(filters: GetHistoryDto) {
    const { range, context, location } = filters;
    let startDate: Date | undefined;

    // Calcular fecha de inicio según el rango seleccionado
    if (range === '7d') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      startDate = d;
    } else if (range === '30d') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      startDate = d;
    }
    // Si es 'all', startDate se queda undefined y Prisma traerá todo

    // Llamar al repositorio con los datos ya procesados
    return this.repository.findAllMetrics({
      startDate,
      context,
      location,
    });
  }

  // Eliminar
  async removeHealthData(id: string) {
    return this.repository.deleteMetric(id);
  }

  // Editar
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

  async getEvents(filters: GetHistoryDto) {
    const { range } = filters;
    let startDate: Date | undefined;

    if (range === '7d') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      startDate = d;
    } else if (range === '30d') {
      const d = new Date();
      d.setDate(d.getDate() - 30);
      startDate = d;
    }

    return this.repository.findAllEvents({
      startDate,
    });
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
