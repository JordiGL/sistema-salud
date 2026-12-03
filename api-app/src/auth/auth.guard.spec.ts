import { describe, it, expect, vi } from 'vitest';
import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard.js';
import type { AuthService } from './business/auth.service.js';

const SECRET = 'secreto-de-prueba';
const jwt = new JwtService({ secret: SECRET });
const isSessionCurrent = vi.fn().mockResolvedValue(true);
const guard = new AuthGuard(jwt, {
  isSessionCurrent,
} as unknown as AuthService);

const contextWith = (authorization?: string) => {
  const request: { headers: { authorization?: string }; user?: unknown } = {
    headers: { authorization },
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { context, request };
};

describe('AuthGuard', () => {
  it('deja pasar un token válido y guarda el usuario en la petición', async () => {
    const token = await jwt.signAsync({ sub: 'u1', email: 'a@b.c' });
    const { context, request } = contextWith(`Bearer ${token}`);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toMatchObject({ sub: 'u1' });
  });

  it.each([
    ['sin cabecera', undefined],
    ['sin "Bearer"', 'token-suelto'],
    ['otro esquema', 'Basic dXNlcjpwYXNz'],
    ['token mal formado', 'Bearer no-es-un-jwt'],
  ])('rechaza %s', async (_, header) => {
    await expect(
      guard.canActivate(contextWith(header).context),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza un token firmado con otra clave', async () => {
    const forged = await new JwtService({ secret: 'otra-clave' }).signAsync({
      sub: 'u1',
    });
    await expect(
      guard.canActivate(contextWith(`Bearer ${forged}`).context),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza un token caducado', async () => {
    const expired = await jwt.signAsync({ sub: 'u1' }, { expiresIn: -10 });
    await expect(
      guard.canActivate(contextWith(`Bearer ${expired}`).context),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rechaza un token anulado al cerrar sesión', async () => {
    isSessionCurrent.mockResolvedValueOnce(false);
    const token = await jwt.signAsync({ sub: 'u1', ver: 0 });
    await expect(
      guard.canActivate(contextWith(`Bearer ${token}`).context),
    ).rejects.toThrow(UnauthorizedException);
    expect(isSessionCurrent).toHaveBeenLastCalledWith('u1', 0);
  });

  it('un fallo de la base de datos no se hace pasar por sesión caducada', async () => {
    isSessionCurrent.mockRejectedValueOnce(new Error('sin conexión'));
    const token = await jwt.signAsync({ sub: 'u1' });
    await expect(
      guard.canActivate(contextWith(`Bearer ${token}`).context),
    ).rejects.toThrow('sin conexión');
  });
});
