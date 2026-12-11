import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfilesModule } from '../profiles/profiles.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { HealthController } from './presentation/health.controller.js';
import { HealthService } from './business/health.service.js';
import { HealthRepository } from './persistence/health.repository.js';

@Module({
  imports: [AuthModule, ProfilesModule, NotificationsModule, SettingsModule],
  controllers: [HealthController],
  providers: [HealthService, HealthRepository],
})
export class HealthModule {}
