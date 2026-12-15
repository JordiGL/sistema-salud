import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../../auth/auth.guard.js';
import { ModuleGuard, RequireModule } from '../../auth/module.guard.js';
import {
  AbilityGuard,
  CheckAbility,
  type ProfileRequest,
} from '../../permissions/ability.guard.js';
import { DevicesService } from '../business/devices.service.js';
import { BandDto, DeviceNameDto, PauseDto } from './dtos/device.dto.js';

// Las bases de un perfil, gestionadas desde la web (módulo «Base en casa»).
@Controller('profiles/:profileId/devices')
@UseGuards(AuthGuard, AbilityGuard, ModuleGuard)
@RequireModule('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @CheckAbility('read', 'Device')
  @Get()
  list(@Param('profileId') profileId: string) {
    return this.devices.list(profileId);
  }

  @CheckAbility('create', 'Device')
  @Post()
  create(
    @Param('profileId') profileId: string,
    @Body() body: DeviceNameDto,
    @Req() request: ProfileRequest,
  ) {
    return this.devices.create(profileId, body.name, request.user!.sub);
  }

  @CheckAbility('read', 'Device')
  @Get('options')
  getOptions(@Param('profileId') profileId: string) {
    return this.devices.getOptions(profileId);
  }

  @CheckAbility('update', 'Device')
  @Put('options')
  updateOptions(@Param('profileId') profileId: string, @Body() body: unknown) {
    return this.devices.updateOptions(profileId, body);
  }

  @CheckAbility('read', 'Device')
  @Get('pause')
  getPause(@Param('profileId') profileId: string) {
    return this.devices.getPause(profileId);
  }

  /** Pausa los avisos un rato (ejercicio). 0 la quita. */
  @CheckAbility('update', 'Device')
  @Put('pause')
  pause(@Param('profileId') profileId: string, @Body() body: PauseDto) {
    return this.devices.pause(profileId, body.minutes);
  }

  @CheckAbility('update', 'Device')
  @Patch(':id')
  @HttpCode(204)
  rename(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() body: DeviceNameDto,
  ) {
    return this.devices.rename(profileId, id, body.name);
  }

  /** Qué banda lee la base, entre las que ve. */
  @CheckAbility('update', 'Device')
  @Put(':id/band')
  @HttpCode(204)
  chooseBand(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() body: BandDto,
  ) {
    return this.devices.chooseBand(profileId, id, body.address);
  }

  @CheckAbility('delete', 'Device')
  @Delete(':id')
  @HttpCode(204)
  revoke(@Param('profileId') profileId: string, @Param('id') id: string) {
    return this.devices.revoke(profileId, id);
  }
}
