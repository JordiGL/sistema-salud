import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { IsNotEmpty, IsObject, IsString, MaxLength } from 'class-validator';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { PasskeyService } from '../business/passkey.service.js';
import { LoginRateLimitGuard } from './login-rate-limit.guard.js';

class PasskeyLoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  challengeToken: string;

  /** Respuesta del navegador tal cual; la valida la librería. */
  @IsObject()
  response: object;
}

/** Entrar con la huella (sin sesión). */
@Controller('auth/passkeys/login')
export class PasskeyLoginController {
  constructor(private readonly passkeys: PasskeyService) {}

  @Post('options')
  @HttpCode(HttpStatus.OK)
  options() {
    return this.passkeys.loginOptions();
  }

  // El mismo freno que el login con contraseña.
  @UseGuards(LoginRateLimitGuard)
  @Post()
  @HttpCode(HttpStatus.OK)
  login(@Body() body: PasskeyLoginDto) {
    return this.passkeys.login(
      body.challengeToken,
      body.response as AuthenticationResponseJSON,
    );
  }
}
