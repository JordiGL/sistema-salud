import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  ValidateNested,
} from 'class-validator';
import { NotificationsService } from '../business/notifications.service.js';
import { AuthGuard } from '../../auth/auth.guard.js';
import { RemindersService } from '../business/reminders.service.js';
import { CronSecretGuard } from './cron-secret.guard.js';
import { ModuleGuard, RequireModule } from '../../auth/module.guard.js';
import {
  AbilityGuard,
  CheckAbility,
  type ProfileRequest,
} from '../../permissions/ability.guard.js';

class SubscriptionKeysDto {
  @IsString()
  p256dh: string;

  @IsString()
  auth: string;
}

/**
 * Los servicios de avisos de los navegadores: Chrome y derivados, Firefox, Edge y Safari. La API
 * envía a la dirección que recibe: con cualquier otra, haría peticiones a donde le dijeran.
 */
const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  /\.google\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
  /\.push\.apple\.com$/,
];

class PushSubscriptionDto {
  @IsUrl({ protocols: ['https'], host_whitelist: PUSH_HOSTS })
  endpoint: string;

  // El navegador lo incluye en subscription.toJSON(); no se usa.
  @IsOptional()
  expirationTime?: number | null;

  @IsDefined()
  @ValidateNested()
  @Type(() => SubscriptionKeysDto)
  keys: SubscriptionKeysDto;
}

class SubscribeDto {
  // @ValidateNested deja pasar un valor ausente: hace falta @IsDefined.
  @IsDefined()
  @ValidateNested()
  @Type(() => PushSubscriptionDto)
  subscription: PushSubscriptionDto;

  @IsIn(['danger', 'warning'])
  minLevel: 'danger' | 'warning';

  @IsOptional()
  @IsIn(['es', 'ca'])
  locale?: string;
}

class EndpointDto {
  @IsString()
  endpoint: string;
}

/** Dispositivos de la cuenta y envío programado de los recordatorios. */
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly reminders: RemindersService,
  ) {}

  /** Público: el navegador la necesita para suscribirse. */
  @Get('public-key')
  getPublicKey() {
    return this.notifications.getPublicKey();
  }

  @Post('subscriptions')
  @UseGuards(AuthGuard, ModuleGuard)
  @RequireModule('alerts')
  @HttpCode(HttpStatus.NO_CONTENT)
  subscribe(@Req() request: ProfileRequest, @Body() body: SubscribeDto) {
    return this.notifications.subscribe(request.user!.sub, {
      endpoint: body.subscription.endpoint,
      p256dh: body.subscription.keys.p256dh,
      auth: body.subscription.keys.auth,
      minLevel: body.minLevel,
      locale: body.locale ?? 'es',
    });
  }

  @Delete('subscriptions')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  unsubscribe(@Req() request: ProfileRequest, @Body() body: EndpointDto) {
    return this.notifications.unsubscribe(request.user!.sub, body.endpoint);
  }

  @Post('test')
  @UseGuards(AuthGuard, ModuleGuard)
  @RequireModule('alerts')
  @HttpCode(HttpStatus.NO_CONTENT)
  sendTest(@Req() request: ProfileRequest, @Body() body: EndpointDto) {
    return this.notifications.sendTest(request.user!.sub, body.endpoint);
  }

  /** La llama el programador cada 5 minutos; la API decide si toca avisar. */
  @Post('reminders/run')
  @UseGuards(CronSecretGuard)
  @HttpCode(HttpStatus.OK)
  runReminders() {
    return this.reminders.run();
  }
}

/** Recordatorio de un perfil: exige sesión y acceso al perfil (el lector solo lo consulta). */
@Controller('profiles/:profileId/reminder')
@UseGuards(AuthGuard, AbilityGuard, ModuleGuard)
@RequireModule('alerts')
export class ProfileReminderController {
  constructor(private readonly reminders: RemindersService) {}

  @CheckAbility('read', 'Reminder')
  @Get()
  getReminder(@Param('profileId') profileId: string) {
    return this.reminders.getConfig(profileId);
  }

  @CheckAbility('update', 'Reminder')
  @Put()
  updateReminder(@Param('profileId') profileId: string, @Body() body: unknown) {
    return this.reminders.updateConfig(profileId, body);
  }

  /** Prueba: envía el recordatorio ya a los dispositivos de la cuenta, sin afectar al aviso del día. */
  @CheckAbility('test', 'Reminder')
  @Post('test')
  @HttpCode(HttpStatus.OK)
  testReminder(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    return this.reminders.sendTest(profileId, request.user!.sub);
  }
}
