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

  /**
   * Añade o cambia entradas de un objeto guardado sin tocar las demás. En una sola orden: dos cambios a
   * la vez no se pisan, como pasaría leyéndolo y escribiéndolo entero.
   */
  async mergeValue(
    profileId: string,
    key: string,
    entries: Record<string, unknown>,
  ): Promise<void> {
    const json = JSON.stringify(entries);
    await this.prisma.$executeRaw`
      INSERT INTO "Setting" ("profileId", "key", "value", "updatedAt")
      VALUES (${profileId}, ${key}, ${json}::jsonb, CURRENT_TIMESTAMP)
      ON CONFLICT ("profileId", "key") DO UPDATE
      SET "value" = "Setting"."value" || EXCLUDED."value", "updatedAt" = CURRENT_TIMESTAMP`;
  }

  /** Quita una entrada de un objeto guardado sin tocar las demás, también en una sola orden. */
  async removeEntry(
    profileId: string,
    key: string,
    entry: string,
  ): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "Setting" SET "value" = "value" - ${entry}::text, "updatedAt" = CURRENT_TIMESTAMP
      WHERE "profileId" = ${profileId} AND "key" = ${key}`;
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
