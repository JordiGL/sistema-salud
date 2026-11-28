import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SettingsController } from './presentation/settings.controller';
import { SettingsService } from './business/settings.service';
import { SettingsRepository } from './persistence/settings.repository';

@Module({
  imports: [AuthModule],
  controllers: [SettingsController],
  providers: [SettingsService, SettingsRepository],
})
export class SettingsModule {}
