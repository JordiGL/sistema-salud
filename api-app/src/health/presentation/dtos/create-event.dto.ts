import {
  IsDateString,
  Matches,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  IsUUID,
} from 'class-validator';
import { NoNullChar } from '../../../common/no-null-char.js';
import { OPTION_VALUE } from '../../business/metric-options.js';

export class CreateEventDto {
  @IsNotEmpty()
  @IsString()
  @Matches(OPTION_VALUE, { message: 'Tipo de evento no válido' })
  type: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @NoNullChar()
  notes?: string;

  /** Identificador generado en el dispositivo: reenviar el mismo registro no lo duplica. */
  @IsOptional()
  @IsUUID()
  clientId?: string;
}
