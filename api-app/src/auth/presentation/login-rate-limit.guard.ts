import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

const LIMIT = 10;
const WINDOW_MS = 60_000;

/**
 * Freno a la fuerza bruta en el login: 10 intentos por minuto por IP.
 * Cuenta en memoria (cada instancia de Vercel la suya). La web ya limita a 5 por IP.
 * Propio en vez de @nestjs/throttler, que es CommonJS y no carga NestJS 12 en Vercel.
 */
@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const key = request.ip ?? 'desconocida';
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter(
      (t) => now - t < WINDOW_MS,
    );

    if (recent.length >= LIMIT) {
      this.hits.set(key, recent);
      throw new HttpException(
        'Demasiados intentos',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 1000) {
      for (const [k, times] of this.hits) {
        if (times.every((t) => now - t >= WINDOW_MS)) this.hits.delete(k);
      }
    }
    return true;
  }
}
