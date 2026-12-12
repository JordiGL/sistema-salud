import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfilesController } from './presentation/profiles.controller.js';
import { ProfilesService } from './business/profiles.service.js';
import { ProfileRepository } from './persistence/profile.repository.js';
import { AbilityGuard } from '../permissions/ability.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfileRepository, AbilityGuard],
  // Las rutas protegidas de otros módulos usan AbilityGuard.
  exports: [ProfilesService, AbilityGuard],
})
export class ProfilesModule {}
