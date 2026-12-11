import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ProfilesService } from './business/profiles.service.js';
import { canWrite, type ProfileRole } from './business/roles.js';

const VIEWER_CAN_WRITE = 'viewerCanWrite';

/** La ruta cambia solo cosas de la propia cuenta (p. ej. sus avisos): vale también para lectores. */
export const ViewerCanWrite = () => SetMetadata(VIEWER_CAN_WRITE, true);

export type ProfileRequest = Request & {
  user?: { sub: string };
  profile?: { id: string; role: ProfileRole };
};

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Para las rutas /profiles/:profileId/... (después de AuthGuard): la cuenta tiene que tener
 * acceso al perfil. Sin acceso responde 404, como si no existiera (no delata qué perfiles hay),
 * también para los administradores. El lector solo puede leer (403 si intenta cambiar algo).
 */
@Injectable()
export class ProfileAccessGuard implements CanActivate {
  constructor(
    private readonly profiles: ProfilesService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ProfileRequest>();
    const profileId = request.params?.profileId;
    const userId = request.user?.sub;
    if (typeof profileId !== 'string' || !userId) {
      throw new NotFoundException('Perfil no encontrado');
    }

    const role = await this.profiles.getRole(profileId, userId);
    if (!role) throw new NotFoundException('Perfil no encontrado');

    const viewerCanWrite = this.reflector.getAllAndOverride<boolean>(
      VIEWER_CAN_WRITE,
      [context.getHandler(), context.getClass()],
    );
    if (
      !READ_METHODS.has(request.method) &&
      !canWrite(role) &&
      !viewerCanWrite
    ) {
      throw new ForbiddenException('Solo tienes permiso de lectura');
    }

    request.profile = { id: profileId, role };
    return true;
  }
}
