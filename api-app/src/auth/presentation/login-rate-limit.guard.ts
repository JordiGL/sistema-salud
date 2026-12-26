import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { createHash } from 'node:crypto';
import {
  EMAIL_LIMIT,
  LoginRateLimiter,
} from '../business/login-rate-limiter.js';
import { clientIp } from '../../common/client-ip.js';
import { secretsMatch } from '../../common/secret.js';

const header = (request: Request, name: string) => {
  const value = request.headers[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
};

/**
 * Con qué se cuenta el intento. El navegador no llama a la API: lo hace el servidor de la web,
 * así que su IP sería siempre la misma. La web envía la IP del usuario en `X-Client-IP`
 * junto con la clave `CLIENT_IP_SECRET`; solo con la clave correcta se hace caso a esa IP
 * (si no, cualquiera podría saltarse el límite cambiando la cabecera).
 */
export function loginKey(request: Request): string {
  const secret = process.env.CLIENT_IP_SECRET?.trim();
  const forwardedIp = header(request, 'x-client-ip');
  if (
    secret &&
    forwardedIp &&
    secretsMatch(header(request, 'x-client-ip-secret'), secret)
  ) {
    return forwardedIp.slice(0, 64);
  }
  return clientIp(request);
}

/**
 * Clave del correo al que se intenta entrar, o null si no viene. Se guarda su hash, no el
 * correo: la tabla de intentos no dice quién tiene cuenta.
 */
export function emailKey(request: Request): string | null {
  const email = (request.body as { email?: unknown } | undefined)?.email;
  if (typeof email !== 'string' || !email.trim()) return null;
  const hash = createHash('sha256')
    .update(email.trim().toLowerCase())
    .digest('hex');
  return `email:${hash}`;
}

/**
 * Freno a la fuerza bruta en el login: 10 intentos por minuto por IP y 5 por correo
 * (ver LoginRateLimiter).
 * Propio en vez de @nestjs/throttler, que es CommonJS y no carga NestJS 12 en Vercel.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  constructor(private readonly limiter: LoginRateLimiter) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    await this.limiter.hit(loginKey(request));
    const email = emailKey(request);
    if (email) await this.limiter.hit(email, EMAIL_LIMIT);
    return true;
  }
}
