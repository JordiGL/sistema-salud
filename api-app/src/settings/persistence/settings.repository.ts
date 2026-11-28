import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';

/** Acceso a la tabla Setting (clave → JSON). */
@Injectable()
export class SettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getValue(key: string): Promise<unknown> {
    const setting = await this.prisma.setting.findUnique({ where: { key } });
    return setting?.value ?? null;
  }

  async getUpdatedAt(key: string): Promise<Date | null> {
    const setting = await this.prisma.setting.findUnique({
      where: { key },
      select: { updatedAt: true },
    });
    return setting?.updatedAt ?? null;
  }

  async setValue(key: string, value: unknown): Promise<void> {
    const json = value as Prisma.InputJsonValue;
    await this.prisma.setting.upsert({
      where: { key },
      create: { key, value: json },
      update: { value: json },
    });
  }
}
