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
} from '@nestjs/common';
import { HealthService } from '../business/health.service.js';
import { CreateMetricDto } from './dtos/create-metric.dto.js';
import { CreateEventDto } from './dtos/create-event.dto.js';
import { AuthGuard } from '../../auth/auth.guard.js';

import {
  GetHistoryDto,
  UpdateMetricDto,
  UpdateEventDto,
} from './dtos/metric-operations.dto.js';

// Datos de salud: todas las rutas exigen sesión (lectura incluida).
@Controller('metrics')
@UseGuards(AuthGuard)
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Post()
  async addMetric(@Body() createMetricDto: CreateMetricDto) {
    return this.healthService.recordHealthData(createMetricDto);
  }

  @Get()
  async getAllMetrics(@Query() filters: GetHistoryDto) {
    return this.healthService.getHistory(filters);
  }

  @Delete(':id')
  async deleteMetric(@Param('id') id: string) {
    return this.healthService.removeHealthData(id);
  }

  @Patch(':id')
  async updateMetric(
    @Param('id') id: string,
    @Body() updateData: UpdateMetricDto,
  ) {
    return this.healthService.updateHealthData(id, updateData);
  }

  // --- HEALTH EVENTS ---

  @Post('events')
  async addEvent(@Body() createEventDto: CreateEventDto) {
    return this.healthService.recordEvent(createEventDto);
  }

  @Get('events')
  async getEvents(@Query() filters: GetHistoryDto) {
    return this.healthService.getEvents(filters);
  }

  @Delete('events/:id')
  async deleteEvent(@Param('id') id: string) {
    return this.healthService.removeEvent(id);
  }

  @Patch('events/:id')
  async updateEvent(
    @Param('id') id: string,
    @Body() updateData: UpdateEventDto,
  ) {
    return this.healthService.updateEvent(id, updateData);
  }
}
