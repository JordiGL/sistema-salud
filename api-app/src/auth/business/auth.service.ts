import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRepository } from '../persistence/user.repository.js';
import * as bcrypt from 'bcrypt';
import { MIN_PASSWORD_LENGTH, hashPassword } from './passwords.js';
import { enabledModules, type AppModule } from './modules.js';

/**
 * Hash de una contraseña aleatoria que no usa nadie (mismo coste que las reales). Si el correo
 * no existe se compara contra él, para tardar lo mismo y no delatar qué correo es el de la cuenta.
 */
const DUMMY_HASH =
  '$2b$10$Q00CGZH9Ph7i0QBVw14FueQ3.01roeLQdqrliutDH2jqZKVR9w9iy';

/** Mensaje del 401 cuando la contraseña es la temporal y ya ha caducado. */
export const TEMP_PASSWORD_EXPIRED = 'TEMP_PASSWORD_EXPIRED';

/**
 * Una sesión que se usa se renueva sola, pero no para siempre: pasados estos días desde que se
 * entró (con contraseña o huella) hay que volver a entrar.
 */
const MAX_SESSION_DAYS = 90;

interface SessionUser {
  id: string;
  email: string;
  sessionVersion: number;
  mustChangePassword: boolean;
}

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private users: UserRepository,
  ) {}

  async signIn(
    email: string,
    password: string,
    now = new Date(),
  ): Promise<{ access_token: string }> {
    // 1. Buscamos el usuario por el email que nos llega del frontend
    const user = await this.users.findByEmail(email);

    // 2. Comparamos contraseña (también sin usuario: ver DUMMY_HASH)
    const isMatch = await bcrypt.compare(
      password,
      user?.password ?? DUMMY_HASH,
    );

    if (!user || !isMatch || user.disabledAt) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }
    // Solo se dice que ha caducado a quien sabe la contraseña.
    if (
      user.mustChangePassword &&
      user.tempPasswordExpiresAt &&
      user.tempPasswordExpiresAt < now
    ) {
      throw new UnauthorizedException(TEMP_PASSWORD_EXPIRED);
    }

    return this.startSession(user, now);
  }

  /** Abre una sesión de una cuenta ya comprobada (con contraseña o con huella). */
  async startSession(
    user: Pick<SessionUser, 'id' | 'email' | 'sessionVersion'>,
    now = new Date(),
  ): Promise<{ access_token: string }> {
    await this.users.update(user.id, { lastLoginAt: now });
    return this.issueToken(user, now);
  }

  /**
   * Renueva la sesión: con un token todavía válido se emite otro con la caducidad
   * completa. Se comprueba que el usuario siga existiendo y activo.
   * `since` es cuándo se entró, en segundos.
   */
  async refresh(
    email: string,
    since: number,
    now = new Date(),
  ): Promise<{ access_token: string }> {
    const start = new Date(since * 1000);
    if (+now - +start > MAX_SESSION_DAYS * 86_400_000) {
      throw new UnauthorizedException('Sesión demasiado antigua');
    }
    const user = await this.users.findByEmail(email);
    if (!user || user.disabledAt) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }
    return this.issueToken(user, start);
  }

  /**
   * Cuenta del token si no se ha anulado: existe, no está desactivada y su versión de
   * sesión es la del token (los tokens sin versión cuentan como versión 0). Si no, null.
   */
  async getSessionUser(userId: string, version = 0) {
    const user = await this.users.findById(userId);
    return user && !user.disabledAt && user.sessionVersion === version
      ? user
      : null;
  }

  async isSessionCurrent(userId: string, version = 0): Promise<boolean> {
    return (await this.getSessionUser(userId, version)) !== null;
  }

  /** Datos de la propia cuenta (sin nada de salud), con sus módulos activos. */
  async getMe(userId: string) {
    const [user, disabled] = await Promise.all([
      this.users.findById(userId),
      this.users.findDisabledModules(userId),
    ]);
    if (!user) throw new UnauthorizedException();
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
      mustChangePassword: user.mustChangePassword,
      modules: enabledModules(user.isAdmin, disabled.get(userId) ?? []),
    };
  }

  async hasModule(userId: string, module: AppModule): Promise<boolean> {
    return (await this.getMe(userId)).modules.includes(module);
  }

  /**
   * Cambia la contraseña sabiendo la actual. Cierra las demás sesiones de la cuenta y
   * devuelve un token nuevo para seguir en este dispositivo.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ access_token: string }> {
    const user = await this.users.findById(userId);
    if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
      throw new BadRequestException('WRONG_PASSWORD');
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException('PASSWORD_TOO_SHORT');
    }
    if (newPassword === currentPassword) {
      throw new BadRequestException('PASSWORD_UNCHANGED');
    }
    const updated = await this.users.update(
      userId,
      {
        password: await hashPassword(newPassword),
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
      },
      true,
    );
    return this.issueToken(updated);
  }

  /** Cierra la sesión en todos los dispositivos. */
  async signOut(userId: string): Promise<void> {
    await this.users.bumpSessionVersion(userId);
  }

  private async issueToken(
    user: Pick<SessionUser, 'id' | 'email' | 'sessionVersion'>,
    since = new Date(),
  ): Promise<{ access_token: string }> {
    const payload = {
      sub: user.id,
      email: user.email,
      ver: user.sessionVersion,
      since: Math.floor(+since / 1000),
    };
    return { access_token: await this.jwtService.signAsync(payload) };
  }
}
