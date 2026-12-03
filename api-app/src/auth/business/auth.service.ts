import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRepository } from '../persistence/user.repository.js';
import * as bcrypt from 'bcrypt';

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

    if (!user) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }

    // 2. Comparamos contraseña
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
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
    if (!user) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }
    return this.issueToken(user);
  }

  /**
   * true si el token no se ha anulado: el usuario existe y su versión de sesión es la del
   * token. Los tokens emitidos antes de existir la versión cuentan como versión 0.
   */
  async isSessionCurrent(userId: string, version = 0): Promise<boolean> {
    const user = await this.users.findById(userId);
    return user !== null && user.sessionVersion === version;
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
      role: 'admin',
      ver: user.sessionVersion,
    };
    return { access_token: await this.jwtService.signAsync(payload) };
  }
}
