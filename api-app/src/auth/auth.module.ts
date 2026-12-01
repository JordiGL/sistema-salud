import { Module } from '@nestjs/common';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './business/auth.service.js';
import { AuthController } from './presentation/auth.controller.js';
import { HealthRepository } from '../health/persistence/health.repository.js';
import { LoginAttemptRepository } from './persistence/login-attempt.repository.js';
import { LoginRateLimitGuard } from './presentation/login-rate-limit.guard.js';
import { LoginRateLimiter } from './business/login-rate-limiter.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: (configService.get<string>('JWT_EXPIRES_IN') ||
            '1d') as JwtSignOptions['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    HealthRepository,
    LoginAttemptRepository,
    LoginRateLimiter,
    LoginRateLimitGuard,
  ],
  exports: [JwtModule, AuthService],
})
export class AuthModule {}
