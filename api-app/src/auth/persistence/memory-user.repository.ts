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
  };
  return {
    findByEmail: (email: string) =>
      Promise.resolve(email === stored.email ? stored : null),
  };
}
