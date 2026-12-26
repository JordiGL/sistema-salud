import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { clientIp } from '../../common/client-ip.js';
import { LoginRateLimiter } from '../../auth/business/login-rate-limiter.js';
import { DevicesService, type Device } from '../business/devices.service.js';

/** Peticiones por minuto y por IP: una base normal hace muy pocas. */
const DEVICE_LIMIT = 60;

export type DeviceRequest = Request & { device?: Device };

/** Solo para las rutas de las bases: su token, no una sesión de cuenta. */
@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(
    private readonly devices: DevicesService,
    private readonly limiter: LoginRateLimiter,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<DeviceRequest>();
    await this.limiter.hit(`device:${clientIp(request)}`, DEVICE_LIMIT);

    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) throw new UnauthorizedException();
    const device = await this.devices.authenticate(token);
    if (!device) throw new UnauthorizedException();
    request.device = device;
    return true;
  }
}
