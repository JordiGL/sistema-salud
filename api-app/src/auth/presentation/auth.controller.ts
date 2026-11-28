import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from '../business/auth.service.js';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';

// Creamos una clase simple para tipar la entrada
export class SignInDto {
  email: string;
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
}
