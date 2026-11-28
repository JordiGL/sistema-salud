import { Global, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { OptionsModule } from './options/options.module.js';
import { SettingsModule } from './settings/settings.module.js';

@Global()
@Module({
  imports: [
    DatabaseModule, // Cliente único de Prisma
    AuthModule, // 1. Registra rutas de login/register
    HealthModule, // 2. Registra rutas de métricas
    OptionsModule, // 3. Registra rutas de selectores
    SettingsModule, // 4. Umbrales clínicos
  ],
})
export class AppModule {}
