import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { HealthController } from './presentation/health.controller.js';
import { HealthService } from './business/health.service.js';
import { SupabaseRepository } from './persistence/supabase.repository.js';

@Module({
  imports: [AuthModule, NotificationsModule],
  controllers: [HealthController],
  providers: [HealthService, SupabaseRepository],
})
export class HealthModule {}
