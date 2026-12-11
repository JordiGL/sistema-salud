import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { AuthGuard } from '../../auth/auth.guard.js';
import {
  ProfileAccessGuard,
  ViewerCanWrite,
  type ProfileRequest,
} from '../profile-access.guard.js';
import { ProfilesService } from '../business/profiles.service.js';

class AlertPreferencesDto {
  @IsBoolean()
  alerts: boolean;

  @IsBoolean()
  reminders: boolean;
}

@Controller('profiles')
@UseGuards(AuthGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  /** Perfiles a los que tiene acceso la cuenta. */
  @Get()
  list(@Req() request: ProfileRequest) {
    return this.profiles.listForUser(request.user!.sub);
  }

  /** Avisos de este perfil que recibe la cuenta en sus dispositivos. */
  @Get(':profileId/alerts')
  @UseGuards(ProfileAccessGuard)
  getAlerts(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    return this.profiles.getAlerts(profileId, request.user!.sub);
  }

  @Put(':profileId/alerts')
  @UseGuards(ProfileAccessGuard)
  @ViewerCanWrite()
  updateAlerts(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
    @Body() body: AlertPreferencesDto,
  ) {
    return this.profiles.updateAlerts(profileId, request.user!.sub, {
      alerts: body.alerts,
      reminders: body.reminders,
    });
  }
}
