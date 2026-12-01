import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { LoginRateLimiter } from '../business/login-rate-limiter.js';
import { secretsMatch } from '../../common/secret.js';

const header = (request: Request, name: string) => {
  const value = request.headers[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
};

/**
 * Con qué se cuenta el intento. El navegador no llama a la API: lo hace el servidor de la web,
 * así que `request.ip` sería siempre el mismo. La web envía la IP del usuario en `X-Client-IP`
 * junto con la clave `CLIENT_IP_SECRET`; solo con la clave correcta se hace caso a esa IP
 * (si no, cualquiera podría saltarse el límite cambiando la cabecera).
 */
export function loginKey(request: Request): string {
  const secret = process.env.CLIENT_IP_SECRET?.trim();
  const clientIp = header(request, 'x-client-ip');
  if (
    secret &&
    clientIp &&
    secretsMatch(header(request, 'x-client-ip-secret'), secret)
  ) {
    return clientIp.slice(0, 64);
  }
  return request.ip ?? 'desconocida';
}

/**
 * Freno a la fuerza bruta en el login (10 intentos por minuto por IP; ver LoginRateLimiter).
 * Propio en vez de @nestjs/throttler, que es CommonJS y no carga NestJS 12 en Vercel.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  constructor(private readonly limiter: LoginRateLimiter) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    return this.limiter.hit(loginKey(request));
  }
}
