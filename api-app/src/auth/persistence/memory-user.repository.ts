import { hashSync } from 'bcrypt';
import type { NewUser, UserChanges } from './user.repository.js';

type StoredUser = {
  id: string;
  email: string;
  password: string;
  name: string | null;
  createdAt: Date;
  sessionVersion: number;
  isAdmin: boolean;
  disabledAt: Date | null;
  lastLoginAt: Date | null;
  mustChangePassword: boolean;
  tempPasswordExpiresAt: Date | null;
};

/** Solo para tests: UserRepository con las cuentas indicadas en memoria. */
export function memoryUserRepository(
  ...users: { id: string; email: string; password: string; isAdmin?: boolean }[]
) {
  let nextId = 1;
  const stored: StoredUser[] = users.map((user) => ({
    id: user.id,
    email: user.email,
    password: hashSync(user.password, 4),
    name: null,
    createdAt: new Date(),
    sessionVersion: 0,
    isAdmin: user.isAdmin ?? false,
    disabledAt: null,
    lastLoginAt: null,
    mustChangePassword: false,
    tempPasswordExpiresAt: null,
  }));
  const byId = (id: string) => stored.find((u) => u.id === id) ?? null;
  const disabledModules = new Map<string, Set<string>>();
  return {
    findByEmail: (email: string) =>
      Promise.resolve(
        stored.find(
          (u) => u.email.toLowerCase() === email.trim().toLowerCase(),
        ) ?? null,
      ),
    findById: (id: string) => Promise.resolve(byId(id)),
    findAll: () => Promise.resolve([...stored]),
    soleOwnerCounts: () => Promise.resolve(new Map<string, number>()),
    findDisabledModules: (userId?: string) =>
      Promise.resolve(
        new Map(
          [...disabledModules.entries()]
            .filter(([id, set]) => set.size && (!userId || id === userId))
            .map(([id, set]) => [id, [...set]]),
        ),
      ),
    setModuleDisabled: (userId: string, module: string, disabled: boolean) => {
      const set = disabledModules.get(userId) ?? new Set<string>();
      if (disabled) set.add(module);
      else set.delete(module);
      disabledModules.set(userId, set);
      return Promise.resolve();
    },
    deletePushSubscriptions: () => Promise.resolve(),
    create: (data: NewUser) => {
      const user: StoredUser = {
        ...data,
        id: `nuevo${nextId++}`,
        createdAt: new Date(),
        sessionVersion: 0,
        isAdmin: false,
        disabledAt: null,
        lastLoginAt: null,
      };
      stored.push(user);
      return Promise.resolve(user);
    },
    update: (id: string, changes: UserChanges, endSessions = false) => {
      const user = byId(id)!;
      Object.assign(user, changes);
      if (endSessions) user.sessionVersion++;
      return Promise.resolve(user);
    },
    bumpSessionVersion: (id: string) => {
      const user = byId(id);
      if (user) user.sessionVersion++;
      return Promise.resolve();
    },
  };
}
