import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';

const ID = 'last';

/** Fecha de la última copia de seguridad (la apunta scripts/backup.ts) y de su aviso. */
@Injectable()
export class BackupStateRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Null si todavía no se ha apuntado ninguna. */
  async lastAt(): Promise<Date | null> {
    const row = await this.prisma.backupState.findUnique({ where: { id: ID } });
    return row?.lastAt ?? null;
  }

  /**
   * Apunta el aviso si la última copia y el último aviso son anteriores a `limit`. En una sola
   * consulta: si el programador se repite, solo uno recibe la fecha y avisa. Null si no toca.
   */
  async claimWarning(now: Date, limit: Date): Promise<Date | null> {
    const { count } = await this.prisma.backupState.updateMany({
      where: {
        id: ID,
        lastAt: { lt: limit },
        OR: [{ warnedAt: null }, { warnedAt: { lt: limit } }],
      },
      data: { warnedAt: now },
    });
    return count > 0 ? this.lastAt() : null;
  }
}
