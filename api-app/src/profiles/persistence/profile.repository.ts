import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';

export interface ProfileMembership {
  id: string;
  name: string;
  role: string;
  alerts: boolean;
  reminders: boolean;
}

export interface ProfileMemberInfo {
  userId: string;
  email: string;
  name: string | null;
  role: string;
}

export interface AlertPreferences {
  alerts: boolean;
  reminders: boolean;
}

/** Perfiles y acceso de las cuentas a ellos. */
@Injectable()
export class ProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Permiso de la cuenta sobre el perfil, o null si no tiene acceso. */
  async findRole(profileId: string, userId: string): Promise<string | null> {
    const member = await this.prisma.profileMember.findUnique({
      where: { profileId_userId: { profileId, userId } },
      select: { role: true },
    });
    return member?.role ?? null;
  }

  async findName(profileId: string): Promise<string | null> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: profileId },
      select: { name: true },
    });
    return profile?.name ?? null;
  }

  async findForUser(userId: string): Promise<ProfileMembership[]> {
    const members = await this.prisma.profileMember.findMany({
      where: { userId },
      include: { profile: true, alert: true },
      orderBy: { createdAt: 'asc' },
    });
    return members.map((m) => ({
      id: m.profileId,
      name: m.profile.name,
      role: m.role,
      alerts: m.alert?.alerts ?? false,
      reminders: m.alert?.reminders ?? false,
    }));
  }

  /** Crea el perfil con quien lo crea como propietario y sus primeros ajustes. */
  async create(
    name: string,
    ownerId: string,
    settings: { key: string; value: string[] }[] = [],
  ): Promise<{ id: string; name: string }> {
    return this.prisma.profile.create({
      data: {
        name,
        members: { create: { userId: ownerId, role: 'owner' } },
        settings: { create: settings },
      },
      select: { id: true, name: true },
    });
  }

  async rename(profileId: string, name: string): Promise<void> {
    await this.prisma.profile.update({
      where: { id: profileId },
      data: { name },
    });
  }

  /** Cuántas mediciones y eventos tiene el perfil. */
  async countData(
    profileId: string,
  ): Promise<{ metrics: number; events: number }> {
    const [metrics, events] = await Promise.all([
      this.prisma.healthMetric.count({ where: { profileId } }),
      this.prisma.healthEvent.count({ where: { profileId } }),
    ]);
    return { metrics, events };
  }

  /** Borra el perfil y, en cascada, mediciones, eventos, ajustes, miembros y avisos. */
  async delete(profileId: string): Promise<void> {
    await this.prisma.profile.delete({ where: { id: profileId } });
  }

  async findMembers(profileId: string): Promise<ProfileMemberInfo[]> {
    const members = await this.prisma.profileMember.findMany({
      where: { profileId },
      include: { user: { select: { email: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return members.map((m) => ({
      userId: m.userId,
      email: m.user.email,
      name: m.user.name,
      role: m.role,
    }));
  }

  async addMember(
    profileId: string,
    userId: string,
    role: string,
  ): Promise<void> {
    await this.prisma.profileMember.create({
      data: { profileId, userId, role },
    });
  }

  async setRole(
    profileId: string,
    userId: string,
    role: string,
  ): Promise<void> {
    await this.prisma.profileMember.update({
      where: { profileId_userId: { profileId, userId } },
      data: { role },
    });
  }

  /** Quita el acceso (y con él sus avisos de ese perfil). */
  async removeMember(profileId: string, userId: string): Promise<void> {
    await this.prisma.profileMember.delete({
      where: { profileId_userId: { profileId, userId } },
    });
  }

  async findAlerts(
    profileId: string,
    userId: string,
  ): Promise<AlertPreferences> {
    const alert = await this.prisma.profileAlert.findUnique({
      where: { profileId_userId: { profileId, userId } },
    });
    return {
      alerts: alert?.alerts ?? false,
      reminders: alert?.reminders ?? false,
    };
  }

  async setAlerts(
    profileId: string,
    userId: string,
    prefs: AlertPreferences,
  ): Promise<void> {
    await this.prisma.profileAlert.upsert({
      where: { profileId_userId: { profileId, userId } },
      create: { profileId, userId, ...prefs },
      update: prefs,
    });
  }
}
