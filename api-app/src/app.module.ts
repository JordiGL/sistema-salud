import { Global, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { AdminModule } from './admin/admin.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';
import { DevicesModule } from './devices/devices.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { ProfilesModule } from './profiles/profiles.module.js';
import { SettingsModule } from './settings/settings.module.js';

@Global()
@Module({
  imports: [
    DatabaseModule, // Cliente único de Prisma
    AuthModule, // 1. Registra rutas de login/register
    HealthModule, // 2. Registra rutas de métricas
    SettingsModule, // 3. Umbrales clínicos
    NotificationsModule, // 4. Notificaciones push
    ProfilesModule, // 5. Perfiles y acceso de las cuentas
    AdminModule, // 6. Gestión de cuentas (administradores)
    DevicesModule, // 7. Bases en casa
  ],
})
export class AppModule {}
