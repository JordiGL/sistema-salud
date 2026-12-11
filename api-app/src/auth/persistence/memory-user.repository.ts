import { hashSync } from 'bcrypt';

/** Solo para tests: UserRepository con las cuentas indicadas en memoria. */
export function memoryUserRepository(
  ...users: { id: string; email: string; password: string }[]
) {
  const stored = users.map((user) => ({
    id: user.id,
    email: user.email,
    password: hashSync(user.password, 4),
    createdAt: new Date(),
    sessionVersion: 0,
    disabledAt: null as Date | null,
  }));
  const byId = (id: string) => stored.find((u) => u.id === id) ?? null;
  return {
    findByEmail: (email: string) =>
      Promise.resolve(stored.find((u) => u.email === email) ?? null),
    findById: (id: string) => Promise.resolve(byId(id)),
    bumpSessionVersion: (id: string) => {
      const user = byId(id);
      if (user) user.sessionVersion++;
      return Promise.resolve();
    },
  };
}
