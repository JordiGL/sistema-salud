import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './business/auth.service.js';
import { Request } from 'express';

const ALLOW_PENDING_PASSWORD = 'allowPendingPassword';

/** La ruta vale también con la contraseña temporal sin cambiar (ver la cuenta y cambiarla). */
export const AllowPendingPassword = () =>
  SetMetadata(ALLOW_PENDING_PASSWORD, true);

/** Mensaje del 403 mientras no se cambie la contraseña temporal. */
export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private jwtService: JwtService,
    private authService: AuthService,
    private reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: Record<string, unknown> }>();
    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException();
    }

    let payload: { sub: string; ver?: number };
    try {
      // Verifica que el token sea válido y haya sido firmado por nosotros
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException();
    }
    // Fuera del try: si falla la base de datos es un 500, no una sesión caducada.
    const user = await this.authService.getSessionUser(
      payload.sub,
      payload.ver,
    );
    if (!user) throw new UnauthorizedException();

    // Con la contraseña temporal solo se puede ver la cuenta y cambiarla.
    const allowPending = this.reflector.getAllAndOverride<boolean>(
      ALLOW_PENDING_PASSWORD,
      [context.getHandler(), context.getClass()],
    );
    if (user.mustChangePassword && !allowPending) {
      throw new ForbiddenException(PASSWORD_CHANGE_REQUIRED);
    }

    request.user = payload;
    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
