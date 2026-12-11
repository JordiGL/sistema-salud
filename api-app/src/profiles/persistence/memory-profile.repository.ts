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
export function memoryProfileRepository(
  profiles: MemoryProfile[],
  /** userId → correo y nombre, para la lista de miembros. */
  users: Record<string, { email: string; name?: string | null }> = {},
) {
  let nextId = 1;
  const find = (profileId: string) => {
    const profile = profiles.find((p) => p.id === profileId);
    if (!profile) throw new Error(`Perfil ${profileId} no existe`);
    return profile;
  };
  const alerts = new Map<string, AlertPreferences>();
  const key = (profileId: string, userId: string) => `${profileId}/${userId}`;
  return {
    findRole: (profileId: string, userId: string) =>
      Promise.resolve(
        profiles.find((p) => p.id === profileId)?.members[userId] ?? null,
      ),
    findName: (profileId: string) =>
      Promise.resolve(profiles.find((p) => p.id === profileId)?.name ?? null),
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
    create: (name: string, ownerId: string) => {
      const profile = {
        id: `nuevo-perfil-${nextId++}`,
        name,
        members: { [ownerId]: 'owner' },
      };
      profiles.push(profile);
      return Promise.resolve({ id: profile.id, name });
    },
    rename: (profileId: string, name: string) => {
      find(profileId).name = name;
      return Promise.resolve();
    },
    countData: (profileId: string) => {
      find(profileId);
      return Promise.resolve({ metrics: 0, events: 0 });
    },
    delete: (profileId: string) => {
      const index = profiles.findIndex((p) => p.id === profileId);
      if (index >= 0) profiles.splice(index, 1);
      return Promise.resolve();
    },
    findMembers: (profileId: string) =>
      Promise.resolve(
        Object.entries(find(profileId).members).map(([userId, role]) => ({
          userId,
          email: users[userId]?.email ?? userId,
          name: users[userId]?.name ?? null,
          role,
        })),
      ),
    addMember: (profileId: string, userId: string, role: string) => {
      find(profileId).members[userId] = role;
      return Promise.resolve();
    },
    setRole: (profileId: string, userId: string, role: string) => {
      find(profileId).members[userId] = role;
      return Promise.resolve();
    },
    removeMember: (profileId: string, userId: string) => {
      delete find(profileId).members[userId];
      alerts.delete(key(profileId, userId));
      return Promise.resolve();
    },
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
