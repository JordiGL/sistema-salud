import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service.js';
import { UserRepository } from '../persistence/user.repository.js';

describe('AuthService', () => {
  const email = 'admin@example.com';
  const password = 'secreta';

  let findUnique: Mock;
  let signAsync: Mock;
  let service: AuthService;

  beforeEach(async () => {
    const hash = await bcrypt.hash(password, 4);
    findUnique = vi.fn().mockResolvedValue({
      id: 'u1',
      email,
      password: hash,
      sessionVersion: 0,
    });
    signAsync = vi.fn().mockResolvedValue('token-firmado');

    service = new AuthService(
      { signAsync } as unknown as JwtService,
      { findByEmail: findUnique } as unknown as UserRepository,
    );
  });

  it('devuelve un token con credenciales correctas', async () => {
    await expect(service.signIn(email, password)).resolves.toEqual({
      access_token: 'token-firmado',
    });
    expect(findUnique).toHaveBeenCalledWith(email);
    expect(signAsync).toHaveBeenCalledWith({
      sub: 'u1',
      email,
      ver: 0,
    });
  });

  it('rechaza una contraseña incorrecta', async () => {
    await expect(service.signIn(email, 'otra')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('rechaza un usuario que no existe', async () => {
    findUnique.mockResolvedValue(null);
    await expect(
      service.signIn('nadie@example.com', password),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('renueva el token si el usuario sigue existiendo', async () => {
    await expect(service.refresh(email)).resolves.toEqual({
      access_token: 'token-firmado',
    });
    expect(signAsync).toHaveBeenCalledWith({
      sub: 'u1',
      email,
      ver: 0,
    });
  });

  it('no renueva el token de un usuario que ya no existe', async () => {
    findUnique.mockResolvedValue(null);
    await expect(service.refresh(email)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
