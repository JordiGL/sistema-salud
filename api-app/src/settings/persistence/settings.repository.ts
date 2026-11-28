import { Injectable, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/** Acceso a la tabla Setting (clave → JSON). */
@Injectable()
export class SettingsRepository extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect();
  }

  async getValue(key: string): Promise<unknown> {
    const setting = await this.setting.findUnique({ where: { key } });
    return setting?.value ?? null;
  }

  async setValue(key: string, value: unknown): Promise<void> {
    const json = value as Prisma.InputJsonValue;
    await this.setting.upsert({
      where: { key },
      create: { key, value: json },
      update: { value: json },
    });
  }
}
