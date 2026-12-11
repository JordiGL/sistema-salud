import { Injectable } from '@nestjs/common';
import {
  ProfileRepository,
  type AlertPreferences,
} from '../persistence/profile.repository.js';
import { toRole, type ProfileRole } from './roles.js';

@Injectable()
export class ProfilesService {
  constructor(private readonly repository: ProfileRepository) {}

  /** Permiso de la cuenta sobre el perfil, o null si no tiene acceso. */
  async getRole(
    profileId: string,
    userId: string,
  ): Promise<ProfileRole | null> {
    const role = await this.repository.findRole(profileId, userId);
    return role === null ? null : toRole(role);
  }

  /** Perfiles a los que tiene acceso la cuenta, con su permiso y sus avisos. */
  listForUser(userId: string) {
    return this.repository.findForUser(userId);
  }

  getAlerts(profileId: string, userId: string) {
    return this.repository.findAlerts(profileId, userId);
  }

  async updateAlerts(
    profileId: string,
    userId: string,
    prefs: AlertPreferences,
  ): Promise<AlertPreferences> {
    await this.repository.setAlerts(profileId, userId, prefs);
    return prefs;
  }
}
