import { Injectable } from '@nestjs/common';
import { Prisma, User } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/persistence/prisma.service.js';

export type UserChanges = Pick<
  Prisma.UserUpdateInput,
  | 'name'
  | 'password'
  | 'isAdmin'
  | 'disabledAt'
  | 'lastLoginAt'
  | 'mustChangePassword'
  | 'tempPasswordExpiresAt'
>;

export interface NewUser {
  email: string;
  name: string | null;
  password: string;
  mustChangePassword: boolean;
  tempPasswordExpiresAt: Date | null;
}

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** El correo no distingue mayúsculas. */
  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: 'insensitive' } },
    });
  }

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findAll(): Promise<User[]> {
    return this.prisma.user.findMany({ orderBy: { createdAt: 'asc' } });
  }

  /**
   * Perfiles de los que cada cuenta es la única propietaria activa (si los demás
   * propietarios están desactivados, también cuenta). Solo números, nunca perfiles.
   */
  async soleOwnerCounts(): Promise<Map<string, number>> {
    const owners = await this.prisma.profileMember.findMany({
      where: { role: 'owner' },
      select: {
        profileId: true,
        userId: true,
        user: { select: { disabledAt: true } },
      },
    });
    const active = new Map<string, string[]>();
    for (const o of owners) {
      if (o.user.disabledAt === null) {
        active.set(o.profileId, [...(active.get(o.profileId) ?? []), o.userId]);
      }
    }
    const counts = new Map<string, number>();
    for (const ids of active.values()) {
      if (ids.length === 1) counts.set(ids[0], (counts.get(ids[0]) ?? 0) + 1);
    }
    return counts;
  }

  /** Módulos desactivados de cada cuenta (las que no tienen ninguno no aparecen). */
  async findDisabledModules(userId?: string): Promise<Map<string, string[]>> {
    const rows = await this.prisma.userModule.findMany({
      where: userId ? { userId } : {},
    });
    const byUser = new Map<string, string[]>();
    for (const row of rows) {
      byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row.module]);
    }
    return byUser;
  }

  async setModuleDisabled(
    userId: string,
    module: string,
    disabled: boolean,
  ): Promise<void> {
    if (disabled) {
      await this.prisma.userModule.upsert({
        where: { userId_module: { userId, module } },
        create: { userId, module },
        update: {},
      });
    } else {
      await this.prisma.userModule.deleteMany({ where: { userId, module } });
    }
  }

  /** Quita los dispositivos suscritos a las notificaciones (al desactivarle las alertas). */
  async deletePushSubscriptions(userId: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({ where: { userId } });
  }

  create(data: NewUser): Promise<User> {
    return this.prisma.user.create({ data });
  }

  /** Cambia los datos indicados; con endSessions, además anula sus sesiones abiertas. */
  update(id: string, changes: UserChanges, endSessions = false): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: {
        ...changes,
        ...(endSessions ? { sessionVersion: { increment: 1 } } : {}),
      },
    });
  }

  async bumpSessionVersion(id: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { sessionVersion: { increment: 1 } },
    });
  }
}
