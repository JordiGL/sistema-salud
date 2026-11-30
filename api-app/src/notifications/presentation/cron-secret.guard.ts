import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

const digest = (value: string) => createHash('sha256').update(value).digest();

/**
 * Solo el programador (GitHub Actions) puede lanzar los recordatorios: envía
 * `Authorization: Bearer <CRON_SECRET>`. Sin la variable CRON_SECRET, la ruta queda desactivada.
 */
@Injectable()
export class CronSecretGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret) {
      throw new ServiceUnavailableException(
        'Recordatorios no configurados: falta CRON_SECRET',
      );
    }
    const header =
      context.switchToHttp().getRequest<Request>().headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    // Comparación en tiempo constante (sobre el hash, para que la longitud no importe).
    if (!token || !timingSafeEqual(digest(token), digest(secret))) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
