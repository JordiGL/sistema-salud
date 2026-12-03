import { Injectable } from '@nestjs/common';
import {
  HealthMetric,
  HealthEvent,
  Prisma,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';

export interface MetricsFilter {
  startDate?: Date;
  endDate?: Date;
  context?: string;
  location?: string;
  limit?: number;
}

@Injectable()
export class HealthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createMetric(
    data: Prisma.HealthMetricCreateInput,
  ): Promise<HealthMetric> {
    return this.prisma.healthMetric.create({ data });
  }

  /** Fecha del registro más reciente, o null si no hay ninguno. */
  async findLastMetricDate(): Promise<Date | null> {
    const last = await this.prisma.healthMetric.findFirst({
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return last?.createdAt ?? null;
  }

  async findAllMetrics(filters?: MetricsFilter): Promise<HealthMetric[]> {
    const whereClause: Prisma.HealthMetricWhereInput = {};

    // 1. Filtro por Rango de Fechas
    if (filters?.startDate) {
      whereClause.createdAt = {
        gte: filters.startDate, // 'gte' = Greater Than or Equal (Mayor o igual que)
        lte: filters.endDate || new Date(), // Hasta ahora si no se especifica fin
      };
    }

    // 2. Filtro por Contexto (si no es 'all' o undefined)
    if (filters?.context && filters.context !== 'all') {
      whereClause.measurementContext = filters.context;
    }

    if (filters?.location && filters.location !== 'all') {
      whereClause.weightLocation = filters.location;
    }

    return this.prisma.healthMetric.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      // Opcional: Limitar resultados si se pide (ej: últimos 100)
      take: filters?.limit,
    });
  }

  findMetric(id: string): Promise<HealthMetric | null> {
    return this.prisma.healthMetric.findUnique({ where: { id } });
  }

  async updateMetric(
    id: string,
    data: Prisma.HealthMetricUpdateInput,
  ): Promise<HealthMetric> {
    return this.prisma.healthMetric.update({
      where: { id },
      data,
    });
  }

  async deleteMetric(id: string): Promise<HealthMetric> {
    return this.prisma.healthMetric.delete({
      where: { id },
    });
  }

  // --- HEALTH EVENTS ---

  async createEvent(data: Prisma.HealthEventCreateInput): Promise<HealthEvent> {
    return this.prisma.healthEvent.create({ data });
  }

  async findAllEvents(filters?: MetricsFilter): Promise<HealthEvent[]> {
    const where: Prisma.HealthEventWhereInput = {};
    if (filters?.startDate) {
      where.date = {
        gte: filters.startDate,
        lte: filters.endDate || new Date(),
      };
    }
    return this.prisma.healthEvent.findMany({
      where,
      orderBy: { date: 'desc' },
      take: filters?.limit,
    });
  }

  findEvent(id: string): Promise<HealthEvent | null> {
    return this.prisma.healthEvent.findUnique({ where: { id } });
  }

  async deleteEvent(id: string): Promise<HealthEvent> {
    return this.prisma.healthEvent.delete({ where: { id } });
  }

  async updateEvent(
    id: string,
    data: Prisma.HealthEventUpdateInput,
  ): Promise<HealthEvent> {
    return this.prisma.healthEvent.update({
      where: { id },
      data,
    });
  }
}
