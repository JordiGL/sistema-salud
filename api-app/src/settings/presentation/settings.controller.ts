import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { SettingsService } from '../business/settings.service.js';
import { AuthGuard } from '../../health/common/guards/auth.guard.js';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  /** Público: el modo invitado también colorea los valores con estos umbrales. */
  @Get('thresholds')
  getThresholds() {
    return this.settingsService.getThresholds();
  }

  @Get('thresholds/updated-at')
  getThresholdsUpdatedAt() {
    return this.settingsService.getThresholdsUpdatedAt();
  }

  @Put('thresholds')
  @UseGuards(AuthGuard)
  updateThresholds(@Body() body: unknown) {
    return this.settingsService.updateThresholds(body);
  }
}
