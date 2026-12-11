import {
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsArray, IsString } from 'class-validator';
import { SettingsService } from '../business/settings.service.js';
import { AuthGuard } from '../../auth/auth.guard.js';
import {
  ProfileAccessGuard,
  type ProfileRequest,
} from '../../profiles/profile-access.guard.js';
import { ModuleGuard, RequireModule } from '../../auth/module.guard.js';

class MeasuresDto {
  @IsArray()
  @IsString({ each: true })
  measures!: string[];
}

// Configuración de un perfil: exige sesión y acceso al perfil.
@Controller('profiles/:profileId/settings')
@UseGuards(AuthGuard, ProfileAccessGuard, ModuleGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  /** Medidas que lleva el perfil. */
  @Get('measures')
  getMeasures(@Param('profileId') profileId: string) {
    return this.settingsService.getMeasures(profileId);
  }

  /** Solo el propietario. Al menos una. */
  @Put('measures')
  updateMeasures(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
    @Body() body: MeasuresDto,
  ) {
    return this.settingsService.updateMeasures(
      profileId,
      request.profile?.role === 'owner',
      body.measures,
    );
  }

  @Get('thresholds')
  getThresholds(@Param('profileId') profileId: string) {
    return this.settingsService.getThresholds(profileId);
  }

  @Get('thresholds/updated-at')
  getThresholdsUpdatedAt(@Param('profileId') profileId: string) {
    return this.settingsService.getThresholdsUpdatedAt(profileId);
  }

  // Leerlos sí: los estados de la tabla y las gráficas dependen de ellos.
  @Put('thresholds')
  @RequireModule('thresholds')
  updateThresholds(
    @Param('profileId') profileId: string,
    @Body() body: unknown,
  ) {
    return this.settingsService.updateThresholds(profileId, body);
  }
}
