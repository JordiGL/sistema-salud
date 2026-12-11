import type {
  AlertPreferences,
  ProfileMembership,
} from './profile.repository.js';

export interface MemoryProfile {
  id: string;
  name: string;
  /** userId → permiso */
  members: Record<string, string>;
}

/** Solo para tests: ProfileRepository en memoria. */
export function memoryProfileRepository(profiles: MemoryProfile[]) {
  const alerts = new Map<string, AlertPreferences>();
  const key = (profileId: string, userId: string) => `${profileId}/${userId}`;
  return {
    findRole: (profileId: string, userId: string) =>
      Promise.resolve(
        profiles.find((p) => p.id === profileId)?.members[userId] ?? null,
      ),
    findForUser: (userId: string): Promise<ProfileMembership[]> =>
      Promise.resolve(
        profiles
          .filter((p) => p.members[userId])
          .map((p) => ({
            id: p.id,
            name: p.name,
            role: p.members[userId],
            ...(alerts.get(key(p.id, userId)) ?? {
              alerts: false,
              reminders: false,
            }),
          })),
      ),
    findAlerts: (profileId: string, userId: string) =>
      Promise.resolve(
        alerts.get(key(profileId, userId)) ?? {
          alerts: false,
          reminders: false,
        },
      ),
    setAlerts: (profileId: string, userId: string, prefs: AlertPreferences) => {
      alerts.set(key(profileId, userId), { ...prefs });
      return Promise.resolve();
    },
  };
}
