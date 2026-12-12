import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsNotEmpty, IsObject, IsString, MaxLength } from 'class-validator';
import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { PasskeyService } from '../business/passkey.service.js';
import { AuthGuard } from '../auth.guard.js';

class RegistrationOptionsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password: string;
}

class RegisterPasskeyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  challengeToken: string;

  /** Respuesta del navegador tal cual; la valida la librería. */
  @IsObject()
  response: object;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  deviceName: string;
}

type UserRequest = { user: { sub: string } };

/** Las huellas de la propia cuenta: cada una solo ve y quita las suyas. */
@Controller('auth/passkeys')
@UseGuards(AuthGuard)
export class PasskeyController {
  constructor(private readonly passkeys: PasskeyService) {}

  @Get()
  list(@Req() request: UserRequest) {
    return this.passkeys.list(request.user.sub);
  }

  @Post('register/options')
  @HttpCode(HttpStatus.OK)
  options(@Req() request: UserRequest, @Body() body: RegistrationOptionsDto) {
    return this.passkeys.registrationOptions(request.user.sub, body.password);
  }

  @Post('register')
  register(@Req() request: UserRequest, @Body() body: RegisterPasskeyDto) {
    return this.passkeys.register(
      request.user.sub,
      body.challengeToken,
      body.response as RegistrationResponseJSON,
      body.deviceName,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Req() request: UserRequest, @Param('id') id: string) {
    return this.passkeys.remove(request.user.sub, id);
  }
}
