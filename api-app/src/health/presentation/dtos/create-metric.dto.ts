import {
  IsNumber,
  IsOptional,
  Min,
  Max,
  IsString,
  Matches,
  IsIn,
  IsDateString,
  MaxLength,
  IsUUID,
} from 'class-validator';

import { CONTEXT_KEYS, LOCATION_KEYS } from '../../business/metric-options.js';

export class CreateMetricDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d+\/\d+$/, { message: 'La tensión debe tener formato "120/80"' })
  bloodPressure?: string;

  @IsOptional()
  @IsString()
  @IsIn(CONTEXT_KEYS, {
    message: 'Contexto no válido (use keys: exercise, drainage...)',
  })
  measurementContext?: string;

  @IsOptional()
  @IsString()
  @IsIn(LOCATION_KEYS, {
    message: 'Ubicación no válida (use keys: home, pharmacy...)',
  })
  weightLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(250)
  pulse?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  spo2?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  weight?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  ca125?: number;

  @IsOptional()
  @IsDateString()
  createdAt?: string;

  /** Identificador generado en el dispositivo: reenviar el mismo registro no lo duplica. */
  @IsOptional()
  @IsUUID()
  clientId?: string;
}
