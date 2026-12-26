import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { AuthService } from '../business/auth.service.js';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';
import { AllowPendingPassword, AuthGuard } from '../auth.guard.js';

export class SignInDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password: string;
}

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  // Freno a la fuerza bruta: 10 intentos por minuto (la web ya limita a 5 por IP).
  @UseGuards(LoginRateLimitGuard)
  @HttpCode(HttpStatus.OK)
  @Post('login')
  signIn(@Body() signInDto: SignInDto) {
    return this.authService.signIn(signInDto.email, signInDto.password);
  }

  /** Devuelve un token nuevo a partir de uno todavía válido (renovación de sesión). */
  @UseGuards(AuthGuard)
  @AllowPendingPassword()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(
    @Req() request: { user: { email: string; iat: number; since?: number } },
  ) {
    // Los tokens de antes no llevan `since`: cuentan desde que se emitieron.
    const { email, iat, since = iat } = request.user;
    return this.authService.refresh(email, since);
  }

  /** Anula todos los tokens emitidos al usuario (cierra la sesión en todos los dispositivos). */
  @UseGuards(AuthGuard)
  @AllowPendingPassword()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('logout')
  logout(@Req() request: { user: { sub: string } }) {
    return this.authService.signOut(request.user.sub);
  }
}
