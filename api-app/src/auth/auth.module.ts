import { Module } from '@nestjs/common';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './business/auth.service.js';
import { AuthController } from './presentation/auth.controller.js';
import { MeController } from './presentation/me.controller.js';
import { UserRepository } from './persistence/user.repository.js';
import { LoginAttemptRepository } from './persistence/login-attempt.repository.js';
import { LoginRateLimitGuard } from './presentation/login-rate-limit.guard.js';
import { LoginRateLimiter } from './business/login-rate-limiter.js';
import { ModuleGuard } from './module.guard.js';
import { PasskeyController } from './presentation/passkey.controller.js';
import { PasskeyService } from './business/passkey.service.js';
import { PasskeyRepository } from './persistence/passkey.repository.js';
import { PasskeyLoginController } from './presentation/passkey-login.controller.js';

@Module({
  imports: [
    ConfigModule,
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
  controllers: [
    AuthController,
    MeController,
    PasskeyController,
    PasskeyLoginController,
  ],
  providers: [
    AuthService,
    UserRepository,
    LoginAttemptRepository,
    LoginRateLimiter,
    LoginRateLimitGuard,
    ModuleGuard,
    PasskeyService,
    PasskeyRepository,
  ],
  // UserRepository y PasskeyRepository: para la gestión de cuentas (módulo admin).
  exports: [
    JwtModule,
    AuthService,
    UserRepository,
    PasskeyRepository,
    ModuleGuard,
    // Para limitar también las peticiones de las bases.
    LoginRateLimiter,
  ],
})
export class AuthModule {}
