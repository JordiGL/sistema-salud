import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfilesController } from './presentation/profiles.controller.js';
import { ProfilesService } from './business/profiles.service.js';
import { ProfileRepository } from './persistence/profile.repository.js';
import { ProfileAccessGuard } from './profile-access.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfileRepository, ProfileAccessGuard],
  // Los módulos con rutas /profiles/:profileId/... usan ProfileAccessGuard.
  exports: [ProfilesService, ProfileAccessGuard],
})
export class ProfilesModule {}
