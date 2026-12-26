import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ProfilesModule } from '../profiles/profiles.module.js';
import {
  NotificationsController,
  ProfileReminderController,
} from './presentation/notifications.controller.js';
import { NotificationsService } from './business/notifications.service.js';
import { RemindersService } from './business/reminders.service.js';
import { DeviceRepository } from '../devices/persistence/device.repository.js';
import { HealthRepository } from '../health/persistence/health.repository.js';
import { PushSubscriptionRepository } from './persistence/push-subscription.repository.js';

@Module({
  imports: [AdminModule, AuthModule, SettingsModule, ProfilesModule],
  controllers: [NotificationsController, ProfileReminderController],
  providers: [
    NotificationsService,
    RemindersService,
    PushSubscriptionRepository,
    HealthRepository,
    DeviceRepository,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
