import { Injectable } from '@nestjs/common';
import {
  HealthMetric,
  HealthEvent,
  Prisma,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';

/** Datos de un registro nuevo; el perfil se indica aparte. */
export type NewMetric = Omit<
  Prisma.HealthMetricUncheckedCreateInput,
  'profileId'
>;
export type NewEvent = Omit<
  Prisma.HealthEventUncheckedCreateInput,
  'profileId'
>;

export interface MetricsFilter {
  startDate?: Date;
  endDate?: Date;
  context?: string;
  location?: string;
  limit?: number;
  /** De las mediciones de pulso de una base, solo las posteriores a esta fecha. */
  deviceSince?: Date;
}

/**
 * Lo que manda una base sola: pulso y oxígeno, sin tensión ni peso. Es lo único que crece
 * sin parar.
 */
const DEVICE_HISTORY = {
  source: 'device',
  bloodPressure: null,
  weight: null,
} as const;

/**
 * Todas las consultas van filtradas por perfil, también las de un registro por su id:
 * un id de otro perfil se trata como inexistente (P2025 al editar o borrar).
 */
@Injectable()
export class HealthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createMetric(
    profileId: string,
    data: NewMetric,
  ): Promise<HealthMetric> {
    return this.prisma.healthMetric.create({ data: { ...data, profileId } });
  }

  /** Fecha del registro más reciente del perfil, o null si no hay ninguno. */
  async findLastMetricDate(profileId: string): Promise<Date | null> {
    const last = await this.prisma.healthMetric.findFirst({
      where: { profileId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return last?.createdAt ?? null;
  }

  async findAllMetrics(
    profileId: string,
    filters?: MetricsFilter,
  ): Promise<HealthMetric[]> {
    const whereClause: Prisma.HealthMetricWhereInput = { profileId };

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

    if (filters?.deviceSince) {
      whereClause.OR = [
        { createdAt: { gte: filters.deviceSince } },
        { NOT: DEVICE_HISTORY },
      ];
    }

    return this.prisma.healthMetric.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      // Opcional: Limitar resultados si se pide (ej: últimos 100)
      take: filters?.limit,
    });
  }

  /** Cuántas mediciones de una base quedan antes de `before` (ver deviceSince). */
  countDeviceMetricsBefore(profileId: string, before: Date): Promise<number> {
    return this.prisma.healthMetric.count({
      where: { profileId, ...DEVICE_HISTORY, createdAt: { lt: before } },
    });
  }

  /** Si otra base ya guardó un pulso de esa banda entre esas dos fechas. */
  async hasDeviceMetric(
    profileId: string,
    exceptDeviceId: string,
    sourceName: string,
    from: Date,
    to: Date,
  ): Promise<boolean> {
    const found = await this.prisma.healthMetric.findFirst({
      where: {
        profileId,
        sourceName,
        deviceId: { not: exceptDeviceId },
        pulse: { not: null },
        createdAt: { gt: from, lt: to },
      },
      select: { id: true },
    });
    return !!found;
  }

  findMetric(profileId: string, id: string): Promise<HealthMetric | null> {
    return this.prisma.healthMetric.findUnique({ where: { id, profileId } });
  }

  async updateMetric(
    profileId: string,
    id: string,
    data: Omit<Prisma.HealthMetricUpdateInput, 'values' | 'sources'> & {
      /** null: el registro se queda sin medidas nuevas. */
      values?: Prisma.InputJsonValue | null;
      /** null: ya no queda nada medido con un aparato. */
      sources?: Prisma.InputJsonValue | null;
    },
  ): Promise<HealthMetric> {
    const { values, sources, ...rest } = data;
    return this.prisma.healthMetric.update({
      where: { id, profileId },
      data: {
        ...rest,
        ...(values === undefined
          ? {}
          : { values: values === null ? Prisma.DbNull : values }),
        ...(sources === undefined
          ? {}
          : { sources: sources === null ? Prisma.DbNull : sources }),
      },
    });
  }

  async deleteMetric(profileId: string, id: string): Promise<HealthMetric> {
    return this.prisma.healthMetric.delete({
      where: { id, profileId },
    });
  }

  // --- HEALTH EVENTS ---

  async createEvent(profileId: string, data: NewEvent): Promise<HealthEvent> {
    return this.prisma.healthEvent.create({ data: { ...data, profileId } });
  }

  async findAllEvents(
    profileId: string,
    filters?: MetricsFilter,
  ): Promise<HealthEvent[]> {
    const where: Prisma.HealthEventWhereInput = { profileId };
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

  findEvent(profileId: string, id: string): Promise<HealthEvent | null> {
    return this.prisma.healthEvent.findUnique({ where: { id, profileId } });
  }

  async deleteEvent(profileId: string, id: string): Promise<HealthEvent> {
    return this.prisma.healthEvent.delete({ where: { id, profileId } });
  }

  async updateEvent(
    profileId: string,
    id: string,
    data: Prisma.HealthEventUpdateInput,
  ): Promise<HealthEvent> {
    return this.prisma.healthEvent.update({
      where: { id, profileId },
      data,
    });
  }
}
