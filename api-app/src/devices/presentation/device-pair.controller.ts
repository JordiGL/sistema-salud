import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientIp } from '../../common/client-ip.js';
import { LoginRateLimiter } from '../../auth/business/login-rate-limiter.js';
import { DevicesService } from '../business/devices.service.js';
import { PairDto } from './dtos/device.dto.js';

/** Intentos por minuto y por IP: un código tiene 8 caracteres, y con esto no se adivina. */
const PAIR_LIMIT = 10;

// Lo único que una base puede hacer sin token: canjear el código que le ha dado la web.
@Controller('devices')
export class DevicePairController {
  constructor(
    private readonly devices: DevicesService,
    private readonly limiter: LoginRateLimiter,
  ) {}

  @Post('pair')
  @HttpCode(200)
  async pair(@Body() body: PairDto, @Req() request: Request) {
    await this.limiter.hit(`pair:${clientIp(request)}`, PAIR_LIMIT);
    return this.devices.pair(body.code);
  }
}
