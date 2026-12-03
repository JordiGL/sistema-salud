import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';

/** Intentos de inicio de sesión guardados en la base de datos (compartidos entre instancias). */
@Injectable()
export class LoginAttemptRepository {
  constructor(private readonly prisma: PrismaService) {}

  countSince(key: string, since: Date): Promise<number> {
    return this.prisma.loginAttempt.count({
      where: { key, createdAt: { gte: since } },
    });
  }

  /** Apunta un intento y borra los que ya no cuentan, sean de la clave que sean. */
  async record(key: string, now: Date, keepSince: Date): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.loginAttempt.create({ data: { key, createdAt: now } }),
      this.prisma.loginAttempt.deleteMany({
        where: { createdAt: { lt: keepSince } },
      }),
    ]);
  }
}
