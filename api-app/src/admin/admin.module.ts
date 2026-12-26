import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import {
  AdminBackupController,
  AdminController,
} from './presentation/admin.controller.js';
import { AccountsService } from './business/accounts.service.js';
import { BackupService } from './business/backup.service.js';
import { BackupStateRepository } from './persistence/backup-state.repository.js';
import { ProfilesModule } from '../profiles/profiles.module.js';

@Module({
  // ProfilesModule: exporta AbilityGuard.
  imports: [AuthModule, ProfilesModule],
  controllers: [AdminController, AdminBackupController],
  providers: [AccountsService, BackupService, BackupStateRepository],
  exports: [BackupService],
})
export class AdminModule {}
