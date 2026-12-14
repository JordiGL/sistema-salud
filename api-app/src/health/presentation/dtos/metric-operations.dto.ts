import { Type } from 'class-transformer';
import { IsString, IsOptional, IsEnum, IsInt, Min } from 'class-validator';
import { CreateMetricDto } from './create-metric.dto.js';
import { OmitType, PartialType } from '@nestjs/mapped-types';

import { CreateEventDto } from './create-event.dto.js';
import type { HistoryFilters } from '../../business/health.service.js';

// El identificador del dispositivo solo vale al crear.
export class UpdateMetricDto extends PartialType(
  OmitType(CreateMetricDto, ['clientId'] as const),
) {}
export class UpdateEventDto extends PartialType(
  OmitType(CreateEventDto, ['clientId'] as const),
) {}

export class GetHistoryDto implements HistoryFilters {
  @IsOptional()
  @IsString()
  @IsEnum(['7d', '15d', '30d', 'all'])
  range?: '7d' | '15d' | '30d' | 'all';

  @IsOptional()
  @IsString()
  context?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  deviceDays?: number;
}

export class OlderMetricsDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  deviceDays!: number;
}
