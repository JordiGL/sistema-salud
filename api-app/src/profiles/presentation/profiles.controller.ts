import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsIn, IsString, MaxLength } from 'class-validator';
import { AuthGuard } from '../../auth/auth.guard.js';
import {
  AbilityGuard,
  CheckAbility,
  type ProfileRequest,
} from '../../permissions/ability.guard.js';
import { ProfilesService } from '../business/profiles.service.js';
import { PROFILE_ROLES } from '../business/roles.js';
import { ModuleGuard, RequireModule } from '../../auth/module.guard.js';

class AlertPreferencesDto {
  @IsBoolean()
  alerts: boolean;

  @IsBoolean()
  reminders: boolean;
}

class ProfileNameDto {
  @IsString()
  @MaxLength(60)
  name: string;
}

class AddMemberDto {
  @IsString()
  @MaxLength(254)
  email: string;

  @IsIn(PROFILE_ROLES)
  role: string;
}

class RoleDto {
  @IsIn(PROFILE_ROLES)
  role: string;
}

/** Cuenta y permiso de la petición (los pone AuthGuard y AbilityGuard). */
const actor = (request: ProfileRequest) => ({
  id: request.user!.sub,
  role: request.profile!.role,
});

@Controller('profiles')
@UseGuards(AuthGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  /** Perfiles a los que tiene acceso la cuenta. */
  @Get()
  list(@Req() request: ProfileRequest) {
    return this.profiles.listForUser(request.user!.sub);
  }

  /** Perfil nuevo; quien lo crea es su propietario. */
  @Post()
  create(@Req() request: ProfileRequest, @Body() body: ProfileNameDto) {
    return this.profiles.create(request.user!.sub, body.name);
  }

  @CheckAbility('update', 'Profile')
  @Patch(':profileId')
  @UseGuards(AbilityGuard)
  rename(@Param('profileId') profileId: string, @Body() body: ProfileNameDto) {
    return this.profiles.rename(profileId, body.name);
  }

  /** Qué se borraría con el perfil: mediciones, eventos y quién perdería el acceso. */
  @CheckAbility('delete', 'Profile')
  @Get(':profileId/deletion')
  @UseGuards(AbilityGuard)
  deletion(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    return this.profiles.deletionSummary(actor(request).id, profileId);
  }

  /** El propietario borra el perfil con todos sus datos. */
  @CheckAbility('delete', 'Profile')
  @Delete(':profileId')
  @UseGuards(AbilityGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('profileId') profileId: string) {
    return this.profiles.deleteProfile(profileId);
  }

  /** Quién tiene acceso al perfil (lo ve cualquiera con acceso). */
  @CheckAbility('read', 'Member')
  @Get(':profileId/members')
  @UseGuards(AbilityGuard)
  members(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    const { id, role } = actor(request);
    return this.profiles.listMembers(profileId, id, role);
  }

  @CheckAbility('create', 'Member')
  @Post(':profileId/members')
  @UseGuards(AbilityGuard)
  addMember(@Param('profileId') profileId: string, @Body() body: AddMemberDto) {
    return this.profiles.addMember(profileId, body.email, body.role);
  }

  @CheckAbility('update', 'Member')
  @Patch(':profileId/members/:userId')
  @UseGuards(AbilityGuard)
  changeRole(
    @Param('profileId') profileId: string,
    @Param('userId') userId: string,
    @Body() body: RoleDto,
  ) {
    return this.profiles.changeRole(profileId, userId, body.role);
  }

  /** El propietario quita un acceso; cualquiera puede quitarse a sí mismo (dejar el perfil). */
  @CheckAbility('delete', 'Member')
  @Delete(':profileId/members/:userId')
  @UseGuards(AbilityGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMember(
    @Param('profileId') profileId: string,
    @Param('userId') userId: string,
    @Req() request: ProfileRequest,
  ) {
    return this.profiles.removeMember(request.ability!, profileId, userId);
  }

  /** Avisos de este perfil que recibe la cuenta en sus dispositivos. */
  @CheckAbility('read', 'ProfileAlerts')
  @Get(':profileId/alerts')
  @UseGuards(AbilityGuard)
  getAlerts(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    return this.profiles.getAlerts(profileId, request.user!.sub);
  }

  @CheckAbility('update', 'ProfileAlerts')
  @Put(':profileId/alerts')
  @UseGuards(AbilityGuard, ModuleGuard)
  @RequireModule('alerts')
  updateAlerts(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
    @Body() body: AlertPreferencesDto,
  ) {
    return this.profiles.updateAlerts(profileId, request.user!.sub, {
      alerts: body.alerts,
      reminders: body.reminders,
    });
  }
}
