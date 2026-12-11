import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRepository } from '../persistence/user.repository.js';
import * as bcrypt from 'bcrypt';

/**
 * Hash de una contraseña aleatoria que no usa nadie (mismo coste que las reales). Si el correo
 * no existe se compara contra él, para tardar lo mismo y no delatar qué correo es el de la cuenta.
 */
const DUMMY_HASH =
  '$2b$10$Q00CGZH9Ph7i0QBVw14FueQ3.01roeLQdqrliutDH2jqZKVR9w9iy';

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private users: UserRepository,
  ) {}

  async signIn(
    email: string,
    password: string,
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

    return this.issueToken(user);
  }

  /**
   * Renueva la sesión: con un token todavía válido se emite otro con la caducidad
   * completa. Se comprueba que el usuario siga existiendo.
   */
  async refresh(email: string): Promise<{ access_token: string }> {
    const user = await this.users.findByEmail(email);
    if (!user || user.disabledAt) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }
    return this.issueToken(user);
  }

  /**
   * true si el token no se ha anulado: el usuario existe, no está desactivado y su versión
   * de sesión es la del token. Los tokens emitidos antes de existir la versión cuentan
   * como versión 0.
   */
  async isSessionCurrent(userId: string, version = 0): Promise<boolean> {
    const user = await this.users.findById(userId);
    return user !== null && !user.disabledAt && user.sessionVersion === version;
  }

  /** Cierra la sesión en todos los dispositivos. */
  async signOut(userId: string): Promise<void> {
    await this.users.bumpSessionVersion(userId);
  }

  private async issueToken(user: {
    id: string;
    email: string;
    sessionVersion: number;
  }): Promise<{ access_token: string }> {
    const payload = {
      sub: user.id,
      email: user.email,
      ver: user.sessionVersion,
    };
    return { access_token: await this.jwtService.signAsync(payload) };
  }
}
