import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfilesModule } from '../profiles/profiles.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { HealthController } from './presentation/health.controller.js';
import { LabResultsController } from './presentation/lab-results.controller.js';
import { HealthService } from './business/health.service.js';
import { LabResultsService } from './business/lab-results.service.js';
import { HealthRepository } from './persistence/health.repository.js';
import { LabResultsRepository } from './persistence/lab-results.repository.js';

@Module({
  imports: [AuthModule, ProfilesModule, NotificationsModule, SettingsModule],
  controllers: [HealthController, LabResultsController],
  providers: [
    HealthService,
    HealthRepository,
    LabResultsService,
    LabResultsRepository,
  ],
})
export class HealthModule {}
