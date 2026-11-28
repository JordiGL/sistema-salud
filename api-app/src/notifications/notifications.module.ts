import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { NotificationsController } from './presentation/notifications.controller.js';
import { NotificationsService } from './business/notifications.service.js';
import { PushSubscriptionRepository } from './persistence/push-subscription.repository.js';

@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, PushSubscriptionRepository],
  exports: [NotificationsService],
})
export class NotificationsModule {}
