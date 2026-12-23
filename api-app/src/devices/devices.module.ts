import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfilesModule } from '../profiles/profiles.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { HealthRepository } from '../health/persistence/health.repository.js';
import { DevicesController } from './presentation/devices.controller.js';
import { DevicePairController } from './presentation/device-pair.controller.js';
import { DeviceIngestController } from './presentation/device-ingest.controller.js';
import { DeviceAuthGuard } from './presentation/device-auth.guard.js';
import { DevicesService } from './business/devices.service.js';
import { DeviceRepository } from './persistence/device.repository.js';

@Module({
  imports: [AuthModule, ProfilesModule, SettingsModule, NotificationsModule],
  controllers: [
    DevicesController,
    DeviceIngestController,
    DevicePairController,
  ],
  providers: [
    DevicesService,
    DeviceRepository,
    DeviceAuthGuard,
    HealthRepository,
  ],
})
export class DevicesModule {}
