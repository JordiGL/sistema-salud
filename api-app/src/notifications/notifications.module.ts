import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { NotificationsController } from './presentation/notifications.controller.js';
import { NotificationsService } from './business/notifications.service.js';
import { RemindersService } from './business/reminders.service.js';
import { HealthRepository } from '../health/persistence/health.repository.js';
import { PushSubscriptionRepository } from './persistence/push-subscription.repository.js';

@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    RemindersService,
    PushSubscriptionRepository,
    HealthRepository,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
