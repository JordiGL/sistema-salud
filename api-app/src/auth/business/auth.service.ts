import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SupabaseRepository } from '../../health/persistence/supabase.repository.js';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private repository: SupabaseRepository,
  ) {}

  // MODIFICADO: Ahora acepta email y password
  async signIn(
    email: string,
    password: string,
  ): Promise<{ access_token: string }> {
    // 1. Buscamos el usuario por el email que nos llega del frontend
    const user = await this.repository.findUserByEmail(email);

    if (!user) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }

    // 2. Comparamos contraseña
    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }

    return this.issueToken(user.id, user.email);
  }

  /**
   * Renueva la sesión: con un token todavía válido se emite otro con la caducidad
   * completa. Se comprueba que el usuario siga existiendo.
   */
  async refresh(email: string): Promise<{ access_token: string }> {
    const user = await this.repository.findUserByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Credenciales incorrectas');
    }
    return this.issueToken(user.id, user.email);
  }

  private async issueToken(
    id: string,
    email: string,
  ): Promise<{ access_token: string }> {
    const payload = { sub: id, email, role: 'admin' };
    return { access_token: await this.jwtService.signAsync(payload) };
  }
}
