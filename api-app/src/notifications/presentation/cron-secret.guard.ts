import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { secretsMatch } from '../../common/secret.js';

/**
 * Solo el programador (la base de datos, ver scripts/reminders-cron.sql) puede lanzar los recordatorios: envía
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
    if (!secretsMatch(token, secret)) {
      throw new UnauthorizedException();
    }
    return true;
  }
}
