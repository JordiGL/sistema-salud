import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { IsArray, IsString } from 'class-validator';
import { SettingsService } from '../business/settings.service.js';
import { isOptionKind } from '../business/custom-options.js';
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

  /** Tipos de evento, contextos y lugares propios (los de serie van en el código). */
  @CheckAbility('read', 'Options')
  @Get('options')
  getOptions(@Param('profileId') profileId: string) {
    return this.settingsService.getCustomOptions(profileId);
  }

  @CheckAbility('update', 'Options')
  @Put('options/event-colors/:type')
  setEventColors(
    @Param('profileId') profileId: string,
    @Param('type') type: string,
    @Body() body: unknown,
  ) {
    return this.settingsService.setEventColors(profileId, type, body);
  }

  @CheckAbility('update', 'Options')
  @Delete('options/event-colors/:type')
  resetEventColors(
    @Param('profileId') profileId: string,
    @Param('type') type: string,
  ) {
    return this.settingsService.resetEventColors(profileId, type);
  }

  @CheckAbility('create', 'Options')
  @Post('options/:kind')
  addOption(
    @Param('profileId') profileId: string,
    @Param('kind') kind: string,
    @Body() body: { name?: unknown; color?: unknown; darkColor?: unknown },
  ) {
    if (!isOptionKind(kind)) throw new BadRequestException('OPTION_KIND');
    return this.settingsService.addCustomOption(profileId, kind, body ?? {});
  }

  @CheckAbility('update', 'Options')
  @Patch('options/:kind/:id')
  updateOption(
    @Param('profileId') profileId: string,
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body()
    body: {
      name?: unknown;
      color?: unknown;
      darkColor?: unknown;
      archived?: unknown;
    },
  ) {
    if (!isOptionKind(kind)) throw new BadRequestException('OPTION_KIND');
    return this.settingsService.updateCustomOption(
      profileId,
      kind,
      // El id lleva `custom:`; en la dirección va sin él.
      id.startsWith('custom:') ? id : `custom:${id}`,
      body ?? {},
    );
  }

  /** Medidas propias del perfil (archivadas incluidas). */
  @CheckAbility('read', 'Options')
  @Get('custom-measures')
  getCustomMeasures(@Param('profileId') profileId: string) {
    return this.settingsService.getCustomMeasures(profileId);
  }

  @CheckAbility('create', 'Options')
  @Post('custom-measures')
  addCustomMeasure(
    @Param('profileId') profileId: string,
    @Body() body: unknown,
  ) {
    return this.settingsService.addCustomMeasure(profileId, body);
  }

  @CheckAbility('update', 'Options')
  @Patch('custom-measures/:id')
  updateCustomMeasure(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.settingsService.updateCustomMeasure(
      profileId,
      // El id lleva `custom:`; en la dirección va sin él.
      id.startsWith('custom:') ? id : `custom:${id}`,
      body,
    );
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
