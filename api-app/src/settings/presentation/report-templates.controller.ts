import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ReportTemplatesService } from '../business/report-templates.service.js';
import { AuthGuard } from '../../auth/auth.guard.js';
import { AbilityGuard, CheckAbility } from '../../permissions/ability.guard.js';
import { ModuleGuard, RequireModule } from '../../auth/module.guard.js';

type TemplateBody = { name?: unknown; measures?: unknown };

/** Plantillas de informe de un perfil. Con el módulo del informe activo. */
@Controller('profiles/:profileId/settings/reports')
@UseGuards(AuthGuard, AbilityGuard, ModuleGuard)
@RequireModule('report')
export class ReportTemplatesController {
  constructor(private readonly templates: ReportTemplatesService) {}

  @CheckAbility('read', 'ReportTemplate')
  @Get()
  list(@Param('profileId') profileId: string) {
    return this.templates.list(profileId);
  }

  @CheckAbility('create', 'ReportTemplate')
  @Post()
  add(@Param('profileId') profileId: string, @Body() body: TemplateBody) {
    return this.templates.add(profileId, body ?? {});
  }

  @CheckAbility('update', 'ReportTemplate')
  @Put(':id')
  update(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() body: TemplateBody,
  ) {
    return this.templates.update(profileId, id, body ?? {});
  }

  @CheckAbility('delete', 'ReportTemplate')
  @Delete(':id')
  @HttpCode(204)
  remove(@Param('profileId') profileId: string, @Param('id') id: string) {
    return this.templates.remove(profileId, id);
  }
}
