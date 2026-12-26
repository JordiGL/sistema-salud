import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';
import type { PushSubscription } from '../../generated/prisma/client.js';

export interface SubscriptionData {
  endpoint: string;
  p256dh: string;
  auth: string;
  minLevel: string;
  locale: string;
  userId: string;
}

/** Qué avisos de un perfil: alertas de mediciones o recordatorios. */
export type AlertKind = 'alerts' | 'reminders';

/** Dispositivo suscrito y a cuántos perfiles tiene acceso su cuenta. */
export type PushTarget = PushSubscription & { profileCount: number };

/** Dispositivos suscritos a las notificaciones push (cada uno de una cuenta). */
@Injectable()
export class PushSubscriptionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Dispositivos de las cuentas activas que tienen acceso al perfil y han activado
   * ese aviso para él.
   */
  async findForProfile(
    profileId: string,
    kind: AlertKind,
  ): Promise<PushTarget[]> {
    const rows = await this.prisma.pushSubscription.findMany({
      include: {
        user: { select: { _count: { select: { memberships: true } } } },
      },
      where: {
        user: {
          disabledAt: null,
          // Con el módulo de alertas desactivado no se le envía nada.
          disabledModules: { none: { module: 'alerts' } },
          memberships: {
            some: { profileId, alert: { [kind]: true } },
          },
        },
      },
    });
    return rows.map(({ user, ...subscription }) => ({
      ...subscription,
      profileCount: user._count.memberships,
    }));
  }

  /** Dispositivos de los administradores activos. */
  findForAdmins(): Promise<PushSubscription[]> {
    return this.prisma.pushSubscription.findMany({
      where: { user: { isAdmin: true, disabledAt: null } },
    });
  }

  /** A cuántos perfiles tiene acceso la cuenta. */
  countProfiles(userId: string): Promise<number> {
    return this.prisma.profileMember.count({ where: { userId } });
  }

  findForUser(userId: string): Promise<PushSubscription[]> {
    return this.prisma.pushSubscription.findMany({ where: { userId } });
  }

  findByEndpoint(
    userId: string,
    endpoint: string,
  ): Promise<PushSubscription | null> {
    return this.prisma.pushSubscription.findFirst({
      where: { endpoint, userId },
    });
  }

  /**
   * Crea la suscripción o actualiza sus datos si el dispositivo ya estaba (también si
   * estaba con otra cuenta: pasa a la que tiene ahora la sesión abierta).
   */
  async upsert(data: SubscriptionData): Promise<void> {
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: data.endpoint },
      create: data,
      update: data,
    });
  }

  /** Borra el dispositivo; con userId, solo si es de esa cuenta. */
  async deleteByEndpoint(endpoint: string, userId?: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({
      where: { endpoint, ...(userId ? { userId } : {}) },
    });
  }
}
