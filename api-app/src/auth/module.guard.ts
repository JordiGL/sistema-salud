import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService } from './business/auth.service.js';
import type { AppModule } from './business/modules.js';

const REQUIRED_MODULE = 'requiredModule';

/** La ruta es de un módulo: hace falta tenerlo activo (con ModuleGuard, después de AuthGuard). */
export const RequireModule = (module: AppModule) =>
  SetMetadata(REQUIRED_MODULE, module);

export const MODULE_DISABLED = 'MODULE_DISABLED';

/**
 * Comprueba en la base de datos, en cada petición, que la cuenta tiene activo el módulo
 * de la ruta (ver RequireModule). Si no, 403. Sin módulo indicado deja pasar.
 */
@Injectable()
export class ModuleGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const module = this.reflector.getAllAndOverride<AppModule | undefined>(
      REQUIRED_MODULE,
      [context.getHandler(), context.getClass()],
    );
    if (!module) return true;
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: { sub: string } }>();
    const userId = request.user?.sub;
    if (!userId || !(await this.auth.hasModule(userId, module))) {
      throw new ForbiddenException(MODULE_DISABLED);
    }
    return true;
  }
}
