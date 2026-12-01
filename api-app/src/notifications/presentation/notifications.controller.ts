import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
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

class SubscriptionKeysDto {
  @IsString()
  p256dh: string;

  @IsString()
  auth: string;
}

class PushSubscriptionDto {
  @IsUrl({ protocols: ['https'], require_tld: false })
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
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  subscribe(@Body() body: SubscribeDto) {
    return this.notifications.subscribe({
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
  unsubscribe(@Body() body: EndpointDto) {
    return this.notifications.unsubscribe(body.endpoint);
  }

  @Post('test')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  sendTest(@Body() body: EndpointDto) {
    return this.notifications.sendTest(body.endpoint);
  }

  @Get('reminder')
  @UseGuards(AuthGuard)
  getReminder() {
    return this.reminders.getConfig();
  }

  @Put('reminder')
  @UseGuards(AuthGuard)
  updateReminder(@Body() body: unknown) {
    return this.reminders.updateConfig(body);
  }

  /** Prueba: envía el recordatorio ya, sin afectar al aviso del día. */
  @Post('reminder/test')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  testReminder() {
    return this.reminders.sendTest();
  }

  /** La llama el programador cada 5 minutos; la API decide si toca avisar. */
  @Post('reminders/run')
  @UseGuards(CronSecretGuard)
  @HttpCode(HttpStatus.OK)
  runReminders() {
    return this.reminders.run();
  }
}
