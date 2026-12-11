import { describe, it, expect } from 'vitest';
import { ProfilesService, maskEmail } from './profiles.service.js';
import type { ProfileRepository } from '../persistence/profile.repository.js';
import type { UserRepository } from '../../auth/persistence/user.repository.js';

const members = [
  { userId: 'a', email: 'ana@gmail.com', name: 'Ana', role: 'owner' },
  { userId: 'b', email: 'beto@gmail.com', name: null, role: 'editor' },
  { userId: 'c', email: 'carla@gmail.com', name: 'Carla', role: 'viewer' },
];

const service = new ProfilesService(
  {
    findMembers: () => Promise.resolve(members),
  } as unknown as ProfileRepository,
  {} as UserRepository,
);

describe('maskEmail', () => {
  it('deja la primera letra y el dominio', () => {
    expect(maskEmail('ana@gmail.com')).toBe('a•••@gmail.com');
    expect(maskEmail('sin-arroba')).toBe('•••');
  });
});

describe('ProfilesService.listMembers', () => {
  it('el propietario ve todo', async () => {
    expect(await service.listMembers('p', 'a', 'owner')).toEqual(members);
  });

  it('un editor o lector: su correo, nombre de los demás o correo oculto si no tienen', async () => {
    for (const role of ['editor', 'viewer'] as const) {
      const list = await service.listMembers('p', 'c', role);
      expect(list.map((m) => m.email)).toEqual([
        null,
        'b•••@gmail.com',
        'carla@gmail.com',
      ]);
    }
  });
});
