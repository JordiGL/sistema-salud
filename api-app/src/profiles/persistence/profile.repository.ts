import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/persistence/prisma.service.js';

export interface ProfileMembership {
  id: string;
  name: string;
  role: string;
  alerts: boolean;
  reminders: boolean;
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
