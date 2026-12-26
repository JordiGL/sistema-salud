import {
  Body,
  Controller,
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
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthGuard } from '../../auth/auth.guard.js';
import { AbilityGuard, CheckAbility } from '../../permissions/ability.guard.js';
import { AccountsService } from '../business/accounts.service.js';
import { BackupService } from '../business/backup.service.js';

class CreateAccountDto {
  @IsString()
  @MaxLength(254)
  email: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

class ModuleDto {
  @IsBoolean()
  enabled: boolean;
}

class UpdateAccountDto {
  @IsOptional()
  @IsBoolean()
  disabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isAdmin?: boolean;
}

/** Gestión de cuentas: solo administradores. No da acceso a ningún dato de salud. */
@Controller('admin/users')
@UseGuards(AuthGuard, AbilityGuard)
export class AdminController {
  constructor(private readonly accounts: AccountsService) {}

  @CheckAbility('read', 'Account')
  @Get()
  list() {
    return this.accounts.list();
  }

  /** La contraseña temporal solo se devuelve aquí: hay que dársela al familiar. */
  @CheckAbility('create', 'Account')
  @Post()
  create(@Body() body: CreateAccountDto) {
    return this.accounts.create(body.email, body.name);
  }

  @CheckAbility('update', 'Account')
  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Param('id') id: string) {
    return this.accounts.resetPassword(id);
  }

  @CheckAbility('update', 'Account')
  @Patch(':id')
  update(
    @Req() request: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: UpdateAccountDto,
  ) {
    return this.accounts.update(request.user.sub, id, body);
  }

  @CheckAbility('update', 'Account')
  @Put(':id/modules/:module')
  setModule(
    @Param('id') id: string,
    @Param('module') module: string,
    @Body() body: ModuleDto,
  ) {
    return this.accounts.setModule(id, module, body.enabled);
  }
}

/** Fecha de la última copia de seguridad: solo administradores. */
@Controller('admin/backup')
@UseGuards(AuthGuard, AbilityGuard)
export class AdminBackupController {
  constructor(private readonly backups: BackupService) {}

  @CheckAbility('read', 'Account')
  @Get()
  status() {
    return this.backups.status();
  }
}
