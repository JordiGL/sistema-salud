import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminController } from './presentation/admin.controller.js';
import { AccountsService } from './business/accounts.service.js';
import { ProfilesModule } from '../profiles/profiles.module.js';

@Module({
  // ProfilesModule: exporta AbilityGuard.
  imports: [AuthModule, ProfilesModule],
  controllers: [AdminController],
  providers: [AccountsService],
})
export class AdminModule {}
