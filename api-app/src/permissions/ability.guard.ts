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
import { AuthService } from '../auth/business/auth.service.js';
import { ProfilesService } from '../profiles/business/profiles.service.js';
import {
  defineAbility,
  type Action,
  type AppAbility,
  type Role,
  type Subject,
} from './abilities.js';

export const CHECK_ABILITY = 'checkAbility';

/** Qué hace la ruta. Las reglas de quién puede están en abilities.ts. */
export const CheckAbility = (action: Action, subject: Subject) =>
  SetMetadata(CHECK_ABILITY, { action, subject });

export type ProfileRequest = Request & {
  user?: { sub: string };
  profile?: { id: string; role: Role };
  ability?: AppAbility;
};

/**
 * Comprueba el permiso de la ruta (después de AuthGuard). El permiso se lee de la base de
 * datos en cada petición: quitarlo surte efecto al momento.
 *
 * - Rutas /profiles/:profileId/...: sin acceso al perfil responde 404, como si no existiera
 *   (no delata qué perfiles hay), también a los administradores. Con acceso pero sin
 *   permiso, 403.
 * - Rutas de cuentas: a quien no es administrador, 404, como si la ruta no existiera.
 *
 * Una ruta sin @CheckAbility no deja pasar a nadie.
 */
@Injectable()
export class AbilityGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly profiles: ProfilesService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<
      { action: Action; subject: Subject } | undefined
    >(CHECK_ABILITY, [context.getHandler(), context.getClass()]);
    if (!required) throw new ForbiddenException('NO_PERMISSION_DECLARED');

    const request = context.switchToHttp().getRequest<ProfileRequest>();
    const userId = request.user?.sub;
    const { action, subject } = required;

    if (subject === 'Account') {
      const me = userId ? await this.auth.getMe(userId) : null;
      const ability = me && defineAbility(me, null);
      if (!ability?.can(action, subject)) throw new NotFoundException();
      request.ability = ability;
      return true;
    }

    const profileId = request.params?.profileId;
    if (typeof profileId !== 'string' || !userId) {
      throw new NotFoundException('Perfil no encontrado');
    }
    const role = await this.profiles.getRole(profileId, userId);
    if (!role) throw new NotFoundException('Perfil no encontrado');

    // Ser administrador no cambia nada dentro de un perfil: no hace falta mirarlo.
    const ability = defineAbility({ id: userId, isAdmin: false }, role);
    if (!ability.can(action, subject)) {
      throw new ForbiddenException(
        role === 'viewer' ? 'Solo tienes permiso de lectura' : 'OWNER_ONLY',
      );
    }
    request.profile = { id: profileId, role };
    request.ability = ability;
    return true;
  }
}
