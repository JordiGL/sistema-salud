import { hashSync } from 'bcrypt';

/** Solo para tests: UserRepository con un único usuario en memoria. */
export function memoryUserRepository(user: {
  id: string;
  email: string;
  password: string;
}) {
  const stored = {
    id: user.id,
    email: user.email,
    password: hashSync(user.password, 4),
    createdAt: new Date(),
    sessionVersion: 0,
  };
  return {
    findByEmail: (email: string) =>
      Promise.resolve(email === stored.email ? stored : null),
    findById: (id: string) => Promise.resolve(id === stored.id ? stored : null),
    bumpSessionVersion: () => {
      stored.sessionVersion++;
      return Promise.resolve();
    },
  };
}
