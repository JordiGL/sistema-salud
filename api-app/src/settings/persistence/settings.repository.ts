import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { CustomMeasureRow } from './custom-measure-row.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';

/** Acceso a la tabla Setting (perfil + clave → JSON). */
@Injectable()
export class SettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getValue(profileId: string, key: string): Promise<unknown> {
    const setting = await this.prisma.setting.findUnique({
      where: { profileId_key: { profileId, key } },
    });
    return setting?.value ?? null;
  }

  async getUpdatedAt(profileId: string, key: string): Promise<Date | null> {
    const setting = await this.prisma.setting.findUnique({
      where: { profileId_key: { profileId, key } },
      select: { updatedAt: true },
    });
    return setting?.updatedAt ?? null;
  }

  async setValue(
    profileId: string,
    key: string,
    value: unknown,
  ): Promise<void> {
    const json = value as Prisma.InputJsonValue;
    await this.prisma.setting.upsert({
      where: { profileId_key: { profileId, key } },
      create: { profileId, key, value: json },
      update: { value: json },
    });
  }

  /** La misma clave en todos los perfiles que la tienen guardada. */
  async findAllByKey(
    key: string,
  ): Promise<{ profileId: string; value: unknown }[]> {
    return this.prisma.setting.findMany({
      where: { key },
      select: { profileId: true, value: true },
    });
  }

  /** Medidas propias del perfil, las más antiguas primero. */
  listCustomMeasures(profileId: string): Promise<CustomMeasureRow[]> {
    return this.prisma.customMeasure.findMany({
      where: { profileId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createCustomMeasure(
    profileId: string,
    row: CustomMeasureRow,
  ): Promise<CustomMeasureRow> {
    const alerts = row.alerts as Prisma.InputJsonValue | undefined;
    return this.prisma.customMeasure.create({
      data: { ...row, alerts, profileId },
    });
  }

  async updateCustomMeasure(
    profileId: string,
    id: string,
    data: Partial<Omit<CustomMeasureRow, 'id'>>,
  ): Promise<CustomMeasureRow | null> {
    const result = await this.prisma.customMeasure.updateMany({
      where: { id, profileId },
      data: {
        ...data,
        alerts: data.alerts as Prisma.InputJsonValue | undefined,
      },
    });
    if (result.count === 0) return null;
    return this.prisma.customMeasure.findUnique({ where: { id } });
  }
}
