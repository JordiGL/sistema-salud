import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminController } from './presentation/admin.controller.js';
import { AccountsService } from './business/accounts.service.js';
import { AdminGuard } from './admin.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminController],
  providers: [AccountsService, AdminGuard],
})
export class AdminModule {}
