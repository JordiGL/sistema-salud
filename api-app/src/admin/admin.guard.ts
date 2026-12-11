import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../auth/business/auth.service.js';

/**
 * Para las rutas /admin (después de AuthGuard): la cuenta tiene que ser administradora.
 * Se mira en la base de datos en cada petición, así quitar el permiso surte efecto al
 * momento. Sin permiso responde 404, como si la ruta no existiera.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: { sub: string } }>();
    const userId = request.user?.sub;
    const me = userId ? await this.auth.getMe(userId) : null;
    if (!me?.isAdmin) throw new NotFoundException();
    return true;
  }
}
