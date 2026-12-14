import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Param,
  Body,
  UseGuards,
  Query,
  Req,
} from '@nestjs/common';
import { HealthService } from '../business/health.service.js';
import { CreateMetricDto } from './dtos/create-metric.dto.js';
import { CreateEventDto } from './dtos/create-event.dto.js';
import { AuthGuard } from '../../auth/auth.guard.js';
import {
  AbilityGuard,
  CheckAbility,
  type ProfileRequest,
} from '../../permissions/ability.guard.js';

import {
  GetHistoryDto,
  OlderMetricsDto,
  UpdateMetricDto,
  UpdateEventDto,
} from './dtos/metric-operations.dto.js';

// Datos de salud de un perfil: todas las rutas exigen sesión y acceso al perfil.
@Controller('profiles/:profileId/metrics')
@UseGuards(AuthGuard, AbilityGuard)
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @CheckAbility('create', 'Metric')
  @Post()
  async addMetric(
    @Param('profileId') profileId: string,
    @Body() createMetricDto: CreateMetricDto,
    @Req() request: ProfileRequest,
  ) {
    return this.healthService.recordHealthData(
      profileId,
      createMetricDto,
      request.user!.sub,
    );
  }

  @CheckAbility('read', 'Metric')
  @Get()
  async getAllMetrics(
    @Param('profileId') profileId: string,
    @Query() filters: GetHistoryDto,
  ) {
    return this.healthService.getHistory(profileId, filters);
  }

  @CheckAbility('read', 'Metric')
  @Get('older')
  async countOlderMetrics(
    @Param('profileId') profileId: string,
    @Query() { deviceDays }: OlderMetricsDto,
  ) {
    return this.healthService.countOlderDeviceMetrics(profileId, deviceDays);
  }

  @CheckAbility('delete', 'Metric')
  @Delete(':id')
  async deleteMetric(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
  ) {
    return this.healthService.removeHealthData(profileId, id);
  }

  @CheckAbility('update', 'Metric')
  @Patch(':id')
  async updateMetric(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() updateData: UpdateMetricDto,
  ) {
    return this.healthService.updateHealthData(profileId, id, updateData);
  }

  // --- HEALTH EVENTS ---

  @CheckAbility('create', 'Event')
  @Post('events')
  async addEvent(
    @Param('profileId') profileId: string,
    @Body() createEventDto: CreateEventDto,
    @Req() request: ProfileRequest,
  ) {
    return this.healthService.recordEvent(
      profileId,
      createEventDto,
      request.user!.sub,
    );
  }

  @CheckAbility('read', 'Event')
  @Get('events')
  async getEvents(
    @Param('profileId') profileId: string,
    @Query() filters: GetHistoryDto,
  ) {
    return this.healthService.getEvents(profileId, filters);
  }

  @CheckAbility('delete', 'Event')
  @Delete('events/:id')
  async deleteEvent(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
  ) {
    return this.healthService.removeEvent(profileId, id);
  }

  @CheckAbility('update', 'Event')
  @Patch('events/:id')
  async updateEvent(
    @Param('profileId') profileId: string,
    @Param('id') id: string,
    @Body() updateData: UpdateEventDto,
  ) {
    return this.healthService.updateEvent(profileId, id, updateData);
  }
}
