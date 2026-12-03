import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  IsUUID,
} from 'class-validator';
import { EVENT_TYPES } from '../../business/metric-options.js';

export class CreateEventDto {
  @IsNotEmpty()
  @IsString()
  @IsIn(EVENT_TYPES, { message: 'Tipo de evento no válido' })
  type: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Identificador generado en el dispositivo: reenviar el mismo registro no lo duplica. */
  @IsOptional()
  @IsUUID()
  clientId?: string;
}
