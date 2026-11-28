import { Module } from '@nestjs/common';
import { JwtModule, JwtSignOptions } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthService } from './business/auth.service.js';
import { AuthController } from './presentation/auth.controller.js';
import { SupabaseRepository } from '../health/persistence/supabase.repository.js';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ limit: 10, ttl: 60_000 }]),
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
  providers: [AuthService, SupabaseRepository],
  exports: [JwtModule, AuthService],
})
export class AuthModule {}
