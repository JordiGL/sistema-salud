import { Injectable } from '@nestjs/common';
import {
  HealthEvent,
  HealthMetric,
  Prisma,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';
import type { CustomMeasureRow } from '../../settings/persistence/custom-measure-row.js';
import type { NewEvent, NewMetric } from './health.repository.js';

export interface LabResultsToSave {
  createdMeasures: CustomMeasureRow[];
  /** Propias archivadas que vuelven. */
  restoredMeasures: string[];
  /** Ajuste del perfil con sus medidas activas; null si no cambia. */
  enabled: { key: string; value: string[] } | null;
  metric: NewMetric;
  event: NewEvent | null;
}

/** Guarda un análisis entero en una transacción: o todo, o nada. */
@Injectable()
export class LabResultsRepository {
  constructor(private readonly prisma: PrismaService) {}

  save(
    profileId: string,
    data: LabResultsToSave,
  ): Promise<{ metric: HealthMetric; event: HealthEvent | null }> {
    const { createdMeasures, restoredMeasures, enabled } = data;
    return this.prisma.$transaction(async (tx) => {
      if (createdMeasures.length) {
        await tx.customMeasure.createMany({
          data: createdMeasures.map((row) => ({
            ...row,
            alerts: row.alerts as Prisma.InputJsonValue,
            profileId,
          })),
        });
      }
      if (restoredMeasures.length) {
        await tx.customMeasure.updateMany({
          where: { profileId, id: { in: restoredMeasures } },
          data: { archived: false },
        });
      }
      if (enabled) {
        const { key, value } = enabled;
        await tx.setting.upsert({
          where: { profileId_key: { profileId, key } },
          create: { profileId, key, value },
          update: { value },
        });
      }
      const metric = await tx.healthMetric.create({
        data: { ...data.metric, profileId },
      });
      const event = data.event
        ? await tx.healthEvent.create({ data: { ...data.event, profileId } })
        : null;
      return { metric, event };
    });
  }
}
