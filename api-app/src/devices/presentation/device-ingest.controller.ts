import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DevicesService } from '../business/devices.service.js';
import { DeviceAuthGuard, type DeviceRequest } from './device-auth.guard.js';
import { DeviceBatchDto, HeartbeatDto } from './dtos/device.dto.js';

// Lo único que puede hacer una base: enviar mediciones y saber cómo vigilar.
@Controller('devices')
@UseGuards(DeviceAuthGuard)
export class DeviceIngestController {
  constructor(private readonly devices: DevicesService) {}

  @Post('metrics')
  @HttpCode(200)
  receive(@Body() body: DeviceBatchDto, @Req() request: DeviceRequest) {
    return this.devices.receive(request.device!, body.measurements);
  }

  @Get('config')
  config(@Req() request: DeviceRequest) {
    return this.devices.config(request.device!);
  }

  @Post('heartbeat')
  @HttpCode(204)
  heartbeat(@Body() body: HeartbeatDto, @Req() request: DeviceRequest) {
    return this.devices.heartbeat(request.device!, body);
  }
}
