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
  ProfileAccessGuard,
  ViewerCanWrite,
  type ProfileRequest,
} from '../profile-access.guard.js';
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

/** Cuenta y permiso de la petición (los pone AuthGuard y ProfileAccessGuard). */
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

  @Patch(':profileId')
  @UseGuards(ProfileAccessGuard)
  rename(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
    @Body() body: ProfileNameDto,
  ) {
    return this.profiles.rename(actor(request).role, profileId, body.name);
  }

  /** Qué se borraría con el perfil: mediciones, eventos y quién perdería el acceso. */
  @Get(':profileId/deletion')
  @UseGuards(ProfileAccessGuard)
  deletion(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    const { id, role } = actor(request);
    return this.profiles.deletionSummary(id, role, profileId);
  }

  /** El propietario borra el perfil con todos sus datos. */
  @Delete(':profileId')
  @UseGuards(ProfileAccessGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    return this.profiles.deleteProfile(actor(request).role, profileId);
  }

  /** Quién tiene acceso al perfil (lo ve cualquiera con acceso). */
  @Get(':profileId/members')
  @UseGuards(ProfileAccessGuard)
  members(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    const { id, role } = actor(request);
    return this.profiles.listMembers(profileId, id, role);
  }

  @Post(':profileId/members')
  @UseGuards(ProfileAccessGuard)
  addMember(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
    @Body() body: AddMemberDto,
  ) {
    return this.profiles.addMember(
      actor(request).role,
      profileId,
      body.email,
      body.role,
    );
  }

  @Patch(':profileId/members/:userId')
  @UseGuards(ProfileAccessGuard)
  changeRole(
    @Param('profileId') profileId: string,
    @Param('userId') userId: string,
    @Req() request: ProfileRequest,
    @Body() body: RoleDto,
  ) {
    return this.profiles.changeRole(
      actor(request).role,
      profileId,
      userId,
      body.role,
    );
  }

  /** El propietario quita un acceso; cualquiera puede quitarse a sí mismo (dejar el perfil). */
  @Delete(':profileId/members/:userId')
  @UseGuards(ProfileAccessGuard)
  @ViewerCanWrite()
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMember(
    @Param('profileId') profileId: string,
    @Param('userId') userId: string,
    @Req() request: ProfileRequest,
  ) {
    const { id, role } = actor(request);
    return this.profiles.removeMember(id, role, profileId, userId);
  }

  /** Avisos de este perfil que recibe la cuenta en sus dispositivos. */
  @Get(':profileId/alerts')
  @UseGuards(ProfileAccessGuard)
  getAlerts(
    @Param('profileId') profileId: string,
    @Req() request: ProfileRequest,
  ) {
    return this.profiles.getAlerts(profileId, request.user!.sub);
  }

  @Put(':profileId/alerts')
  @UseGuards(ProfileAccessGuard, ModuleGuard)
  @RequireModule('alerts')
  @ViewerCanWrite()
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
