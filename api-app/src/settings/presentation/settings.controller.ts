import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { SettingsService } from '../business/settings.service.js';
import { AuthGuard } from '../../health/common/guards/auth.guard.js';

// Todas las rutas exigen sesión.
@Controller('settings')
@UseGuards(AuthGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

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
