import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../../auth/auth.guard.js';
import {
  AbilityGuard,
  CheckAbility,
  type ProfileRequest,
} from '../../permissions/ability.guard.js';
import { LabResultsService } from '../business/lab-results.service.js';
import { LabResultsDto } from './dtos/lab-results.dto.js';

/** Resultados de un análisis leído de un PDF en el dispositivo y ya repasados. */
@Controller('profiles/:profileId/lab-results')
@UseGuards(AuthGuard, AbilityGuard)
export class LabResultsController {
  constructor(private readonly labResults: LabResultsService) {}

  // Quien puede crear registros también puede crear medidas propias (abilities.ts).
  @CheckAbility('create', 'Metric')
  @Post()
  record(
    @Param('profileId') profileId: string,
    @Body() data: LabResultsDto,
    @Req() request: ProfileRequest,
  ) {
    return this.labResults.record(
      profileId,
      {
        ...data,
        results: data.results.map(({ key, measure, value }) =>
          measure ? { measure, value } : { key: key!, value },
        ),
      },
      {
        id: request.user!.sub,
        canEnableMeasures: request.ability!.can('update', 'Measures'),
      },
    );
  }
}
