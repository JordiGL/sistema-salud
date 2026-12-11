import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { AuthService } from '../business/auth.service.js';
import { AllowPendingPassword, AuthGuard } from '../auth.guard.js';

class ChangePasswordDto {
  @IsString()
  @MaxLength(200)
  currentPassword: string;

  @IsString()
  @MaxLength(200)
  newPassword: string;
}

type UserRequest = { user: { sub: string } };

/** La propia cuenta. Vale también con la contraseña temporal pendiente de cambiar. */
@Controller('me')
@UseGuards(AuthGuard)
@AllowPendingPassword()
export class MeController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  getMe(@Req() request: UserRequest) {
    return this.auth.getMe(request.user.sub);
  }

  /** Devuelve un token nuevo: las demás sesiones de la cuenta se cierran. */
  @Post('password')
  @HttpCode(HttpStatus.OK)
  changePassword(@Req() request: UserRequest, @Body() body: ChangePasswordDto) {
    return this.auth.changePassword(
      request.user.sub,
      body.currentPassword,
      body.newPassword,
    );
  }
}
