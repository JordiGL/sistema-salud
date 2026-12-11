import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { SettingsService } from '../business/settings.service.js';
import { AuthGuard } from '../../auth/auth.guard.js';
import { ProfileAccessGuard } from '../../profiles/profile-access.guard.js';

// Configuración de un perfil: exige sesión y acceso al perfil.
@Controller('profiles/:profileId/settings')
@UseGuards(AuthGuard, ProfileAccessGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('thresholds')
  getThresholds(@Param('profileId') profileId: string) {
    return this.settingsService.getThresholds(profileId);
  }

  @Get('thresholds/updated-at')
  getThresholdsUpdatedAt(@Param('profileId') profileId: string) {
    return this.settingsService.getThresholdsUpdatedAt(profileId);
  }

  @Put('thresholds')
  updateThresholds(
    @Param('profileId') profileId: string,
    @Body() body: unknown,
  ) {
    return this.settingsService.updateThresholds(profileId, body);
  }
}
