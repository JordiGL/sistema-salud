import { Injectable } from '@nestjs/common';
import { Passkey } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';

export type NewPasskey = Pick<
  Passkey,
  'id' | 'userId' | 'publicKey' | 'counter' | 'transports' | 'deviceName'
>;

@Injectable()
export class PasskeyRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByUser(userId: string): Promise<Passkey[]> {
    return this.prisma.passkey.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Passkey | null> {
    return this.prisma.passkey.findUnique({ where: { id } });
  }

  create(data: NewPasskey): Promise<Passkey> {
    return this.prisma.passkey.create({ data });
  }

  /**
   * Apunta un uso, solo si la huella no se ha usado desde que se pidió el reto: así un reto
   * vale una sola vez, sin guardar los retos. Devuelve si se ha apuntado.
   */
  async markUsed(
    id: string,
    counter: number,
    issuedAt: Date,
    now: Date,
  ): Promise<boolean> {
    const { count } = await this.prisma.passkey.updateMany({
      where: {
        id,
        OR: [{ lastUsedAt: null }, { lastUsedAt: { lt: issuedAt } }],
      },
      data: { counter, lastUsedAt: now },
    });
    return count > 0;
  }

  async deleteAll(userId: string): Promise<void> {
    await this.prisma.passkey.deleteMany({ where: { userId } });
  }

  /** Cuántas huellas tiene cada cuenta (las que no tienen ninguna no aparecen). */
  async countByUser(): Promise<Map<string, number>> {
    const rows = await this.prisma.passkey.groupBy({
      by: ['userId'],
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.userId, r._count._all]));
  }

  /** Solo borra si es de esa cuenta; devuelve si había algo que borrar. */
  async delete(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.passkey.deleteMany({
      where: { id, userId },
    });
    return count > 0;
  }
}
