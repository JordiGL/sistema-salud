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
  let update: Mock;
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
    update = vi.fn((id: string, changes: object) =>
      Promise.resolve({ id, email, sessionVersion: 1, ...changes }),
    );

    service = new AuthService(
      { signAsync } as unknown as JwtService,
      {
        findByEmail: findUnique,
        findById: findUnique,
        update,
      } as unknown as UserRepository,
    );
  });

  it('devuelve un token con credenciales correctas', async () => {
    const now = new Date('2026-12-26T10:00:00Z');
    await expect(service.signIn(email, password, now)).resolves.toEqual({
      access_token: 'token-firmado',
    });
    expect(findUnique).toHaveBeenCalledWith(email);
    expect(signAsync).toHaveBeenCalledWith({
      sub: 'u1',
      email,
      ver: 0,
      since: +now / 1000,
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

  it('renueva el token sin olvidar cuándo se entró', async () => {
    const since = Date.now() / 1000 - 86_400;
    await expect(service.refresh(email, since)).resolves.toEqual({
      access_token: 'token-firmado',
    });
    expect(signAsync).toHaveBeenCalledWith({
      sub: 'u1',
      email,
      ver: 0,
      since: Math.floor(since),
    });
  });

  it('a los 90 días de entrar ya no se renueva', async () => {
    const now = new Date('2026-12-26T10:00:00Z');
    const daysAgo = (days: number) => +now / 1000 - days * 86_400;
    await expect(
      service.refresh(email, daysAgo(89), now),
    ).resolves.toBeDefined();
    await expect(
      service.refresh(email, daysAgo(91), now),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('guarda la fecha del último acceso', async () => {
    const now = new Date('2026-12-11T10:00:00Z');
    await service.signIn(email, password, now);
    expect(update).toHaveBeenCalledWith('u1', { lastLoginAt: now });
  });

  it('rechaza una cuenta desactivada aunque la contraseña sea correcta', async () => {
    findUnique.mockResolvedValue({
      ...(await findUnique()),
      disabledAt: new Date(),
    });
    await expect(service.signIn(email, password)).rejects.toThrow(
      'Credenciales incorrectas',
    );
    await expect(
      service.refresh(email, Date.now() / 1000),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('una contraseña temporal caducada no deja entrar, y lo dice', async () => {
    findUnique.mockResolvedValue({
      ...(await findUnique()),
      mustChangePassword: true,
      tempPasswordExpiresAt: new Date('2026-12-01T00:00:00Z'),
    });
    await expect(
      service.signIn(email, password, new Date('2026-12-11T00:00:00Z')),
    ).rejects.toThrow('TEMP_PASSWORD_EXPIRED');
    await expect(
      service.signIn(email, password, new Date('2026-11-30T00:00:00Z')),
    ).resolves.toEqual({ access_token: 'token-firmado' });
  });

  describe('cambiar la contraseña', () => {
    it('con la actual correcta guarda la nueva, quita la temporal y cierra las demás sesiones', async () => {
      await expect(
        service.changePassword('u1', password, 'una-nueva-larga'),
      ).resolves.toEqual({ access_token: 'token-firmado' });
      const [, changes, endSessions] = update.mock.calls[0] as [
        string,
        { password: string; mustChangePassword: boolean },
        boolean,
      ];
      expect(await bcrypt.compare('una-nueva-larga', changes.password)).toBe(
        true,
      );
      expect(changes).toMatchObject({
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
      });
      expect(endSessions).toBe(true);
      expect(signAsync).toHaveBeenCalledWith(
        expect.objectContaining({ ver: 1 }),
      );
    });

    it.each([
      ['la actual es incorrecta', 'mala', 'una-nueva-larga', 'WRONG_PASSWORD'],
      ['la nueva es corta', password, 'corta', 'PASSWORD_TOO_SHORT'],
    ])('falla si %s', async (_, current, next, message) => {
      await expect(service.changePassword('u1', current, next)).rejects.toThrow(
        message,
      );
      expect(update).not.toHaveBeenCalled();
    });
  });

  it('no renueva el token de un usuario que ya no existe', async () => {
    findUnique.mockResolvedValue(null);
    await expect(
      service.refresh(email, Date.now() / 1000),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
