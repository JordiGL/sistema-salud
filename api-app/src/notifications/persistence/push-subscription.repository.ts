import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';
import type { PushSubscription } from '../../generated/prisma/client.js';

export interface SubscriptionData {
  endpoint: string;
  p256dh: string;
  auth: string;
  minLevel: string;
  locale: string;
}

/** Dispositivos suscritos a las notificaciones push. */
@Injectable()
export class PushSubscriptionRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<PushSubscription[]> {
    return this.prisma.pushSubscription.findMany();
  }

  findByEndpoint(endpoint: string): Promise<PushSubscription | null> {
    return this.prisma.pushSubscription.findUnique({ where: { endpoint } });
  }

  /** Crea la suscripción o actualiza sus datos si el dispositivo ya estaba. */
  async upsert(data: SubscriptionData): Promise<void> {
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: data.endpoint },
      create: data,
      update: data,
    });
  }

  async deleteByEndpoint(endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({ where: { endpoint } });
  }
}
