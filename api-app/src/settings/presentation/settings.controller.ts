import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { IsArray, IsString } from 'class-validator';
import { SettingsService } from '../business/settings.service.js';
import { AuthGuard } from '../../auth/auth.guard.js';
import { AbilityGuard, CheckAbility } from '../../permissions/ability.guard.js';
import { ModuleGuard, RequireModule } from '../../auth/module.guard.js';

class MeasuresDto {
  @IsArray()
  @IsString({ each: true })
  measures!: string[];
}

// Configuración de un perfil: exige sesión y acceso al perfil.
@Controller('profiles/:profileId/settings')
@UseGuards(AuthGuard, AbilityGuard, ModuleGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  /** Medidas que lleva el perfil. */
  @CheckAbility('read', 'Measures')
  @Get('measures')
  getMeasures(@Param('profileId') profileId: string) {
    return this.settingsService.getMeasures(profileId);
  }

  /** Solo el propietario. Al menos una. */
  @CheckAbility('update', 'Measures')
  @Put('measures')
  updateMeasures(
    @Param('profileId') profileId: string,
    @Body() body: MeasuresDto,
  ) {
    return this.settingsService.updateMeasures(profileId, body.measures);
  }

  @CheckAbility('read', 'Thresholds')
  @Get('thresholds')
  getThresholds(@Param('profileId') profileId: string) {
    return this.settingsService.getThresholds(profileId);
  }

  @CheckAbility('read', 'Thresholds')
  @Get('thresholds/updated-at')
  getThresholdsUpdatedAt(@Param('profileId') profileId: string) {
    return this.settingsService.getThresholdsUpdatedAt(profileId);
  }

  // Leerlos sí: los estados de la tabla y las gráficas dependen de ellos.
  @CheckAbility('update', 'Thresholds')
  @Put('thresholds')
  @RequireModule('thresholds')
  updateThresholds(
    @Param('profileId') profileId: string,
    @Body() body: unknown,
  ) {
    return this.settingsService.updateThresholds(profileId, body);
  }
}
