import { describe, expect, it, vi } from 'vitest';
import { ProfilesService } from './profiles.service.js';
import type { ProfileRepository } from '../persistence/profile.repository.js';
import type { UserRepository } from '../../auth/persistence/user.repository.js';

describe('crear un perfil', () => {
  it('nace sin CA-125, que es opcional', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'p1', name: 'Ana' });
    const service = new ProfilesService(
      { create } as unknown as ProfileRepository,
      {} as UserRepository,
    );

    await service.create('u1', 'Ana');

    expect(create).toHaveBeenCalledWith('Ana', 'u1', [
      { key: 'measures', value: ['bloodPressure', 'pulse', 'spo2', 'weight'] },
    ]);
  });
});
