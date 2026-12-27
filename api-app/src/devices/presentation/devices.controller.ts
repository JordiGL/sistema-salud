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
import {
  AddPeripheralDto,
  AutoUpdateDto,
  DeviceNameDto,
  PauseDto,
} from './dtos/device.dto.js';

// Las bases de un perfil, gestionadas desde la web (módulo «Base en casa»).
@Controller('profiles/:profileId/devices')
@UseGuards(AuthGuard, AbilityGuard, ModuleGuard)
@RequireModule('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @CheckAbility('read', 'Device')
  @Get()
  list(@Param('profileId') profileId: string, @Req() request: ProfileRequest) {
    return this.devices.list(
      profileId,
      !!request.ability?.can('update', 'Device'),
    );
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

  /** El código para dar de alta una base nueva con la orden de instalación. */
  @CheckAbility('create', 'Device')
  @Post('pairings')
  @HttpCode(200)
  createPairing(
    @Param('profileId') profileId: string,
    @Body() body: DeviceNameDto,
    @Req() request: ProfileRequest,
  ) {
    return this.devices.createPairing(profileId, body.name, request.user!.sub);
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

  /** El código para volver a enlazar una base que ya existe. */
  @CheckAbility('update', 'Device')
  @Post(':id/pairings')
  @HttpCode(200)
  relink(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Req() request: ProfileRequest,
  ) {
    return this.devices.relink(profileId, id, request.user!.sub);
  }

  /** Que la base abra su red para cambiar la wifi. */
  @CheckAbility('update', 'Device')
  @Post(':id/wifi')
  @HttpCode(200)
  requestWifi(@Param('profileId') profileId: string, @Param('id') id: string) {
    return this.devices.requestWifi(profileId, id);
  }

  /** Que la base se actualice desde GitHub. */
  @CheckAbility('update', 'Device')
  @Post(':id/update')
  @HttpCode(200)
  requestUpdate(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
  ) {
    return this.devices.requestCommand(profileId, id, 'update');
  }

  /** Que la base se actualice sola de madrugada cuando haya una versión nueva. */
  @CheckAbility('update', 'Device')
  @Put(':id/auto-update')
  @HttpCode(204)
  setAutoUpdate(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() body: AutoUpdateDto,
  ) {
    return this.devices.setAutoUpdate(profileId, id, body.enabled);
  }

  /** Que la base se reinicie. */
  @CheckAbility('update', 'Device')
  @Post(':id/restart')
  @HttpCode(200)
  requestRestart(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
  ) {
    return this.devices.requestCommand(profileId, id, 'restart');
  }

  @CheckAbility('update', 'Device')
  @Post(':id/peripherals')
  @HttpCode(204)
  addPeripheral(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() body: AddPeripheralDto,
  ) {
    return this.devices.addPeripheral(profileId, id, body);
  }

  @CheckAbility('update', 'Device')
  @Put(':id/peripherals/:peripheralId/pause')
  @HttpCode(204)
  pausePeripheral(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Param('peripheralId') peripheralId: string,
    @Body() body: PauseDto,
  ) {
    return this.devices.pausePeripheral(
      profileId,
      id,
      peripheralId,
      body.paused,
    );
  }

  @CheckAbility('update', 'Device')
  @Delete(':id/peripherals/:peripheralId')
  @HttpCode(204)
  removePeripheral(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Param('peripheralId') peripheralId: string,
  ) {
    return this.devices.removePeripheral(profileId, id, peripheralId);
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

  @CheckAbility('delete', 'Device')
  @Delete(':id')
  @HttpCode(204)
  revoke(@Param('profileId') profileId: string, @Param('id') id: string) {
    return this.devices.revoke(profileId, id);
  }
}
