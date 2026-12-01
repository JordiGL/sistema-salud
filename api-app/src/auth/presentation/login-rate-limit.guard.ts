import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { LoginRateLimiter } from '../business/login-rate-limiter.js';

/**
 * Freno a la fuerza bruta en el login (10 intentos por minuto por IP; ver LoginRateLimiter).
 * Propio en vez de @nestjs/throttler, que es CommonJS y no carga NestJS 12 en Vercel.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  constructor(private readonly limiter: LoginRateLimiter) {}

  canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    return this.limiter.hit(request.ip ?? 'desconocida');
  }
}
