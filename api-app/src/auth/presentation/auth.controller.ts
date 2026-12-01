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
import { AuthGuard } from '../auth.guard.js';

// Creamos una clase simple para tipar la entrada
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
    // Pasamos ambos datos al servicio
    return this.authService.signIn(signInDto.email, signInDto.password);
  }

  /** Devuelve un token nuevo a partir de uno todavía válido (renovación de sesión). */
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Req() request: { user: { email: string } }) {
    return this.authService.refresh(request.user.email);
  }
}
