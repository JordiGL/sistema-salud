import { describe, expect, it } from 'vitest';
import { chooseProfile, requestedProfile } from './profile-choice';

const profiles = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('chooseProfile', () => {
  it('el de la dirección si la cuenta tiene acceso', () => {
    expect(chooseProfile(profiles, 'c', 'b')?.id).toBe('c');
  });
  it('si no, el último usado; si tampoco, el primero', () => {
    expect(chooseProfile(profiles, 'otro', 'b')?.id).toBe('b');
    expect(chooseProfile(profiles, undefined, 'de-otra-cuenta')?.id).toBe('a');
  });
  it('sin perfiles, ninguno', () => {
    expect(chooseProfile([], 'a', 'a')).toBeUndefined();
  });
});

describe('requestedProfile', () => {
  it('solo un valor de texto', () => {
    expect(requestedProfile({ perfil: 'a' })).toBe('a');
    expect(requestedProfile({ perfil: ['a', 'b'] })).toBeUndefined();
    expect(requestedProfile({})).toBeUndefined();
  });
});
