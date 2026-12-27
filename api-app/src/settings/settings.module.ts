import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfilesModule } from '../profiles/profiles.module.js';
import { SettingsController } from './presentation/settings.controller.js';
import { ReportTemplatesController } from './presentation/report-templates.controller.js';
import { ReportTemplatesService } from './business/report-templates.service.js';
import { SettingsService } from './business/settings.service.js';
import { SettingsRepository } from './persistence/settings.repository.js';

@Module({
  imports: [AuthModule, ProfilesModule],
  controllers: [SettingsController, ReportTemplatesController],
  providers: [SettingsService, ReportTemplatesService, SettingsRepository],
  exports: [SettingsService, SettingsRepository],
})
export class SettingsModule {}
