import {
  IsNumber,
  IsOptional,
  Min,
  Max,
  IsString,
  Matches,
  IsIn,
  IsObject,
  IsDateString,
  MaxLength,
  IsUUID,
} from 'class-validator';

import { NoNullChar } from '../../../common/no-null-char.js';
import {
  OPTION_VALUE,
  SESSION_SOURCES,
} from '../../business/metric-options.js';

export class CreateMetricDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d+\/\d+$/, { message: 'La tensión debe tener formato "120/80"' })
  bloodPressure?: string;

  @IsOptional()
  @IsString()
  @Matches(OPTION_VALUE, {
    message: 'Contexto no válido (use keys: exercise, drainage, custom:...)',
  })
  measurementContext?: string;

  @IsOptional()
  @IsString()
  @Matches(OPTION_VALUE, {
    message: 'Ubicación no válida (use keys: home, pharmacy, custom:...)',
  })
  weightLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @NoNullChar()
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

  /** Medidas nuevas: `{ "glucose": 104 }`; al editar, null borra una. Se valida en el servicio. */
  @IsOptional()
  @IsObject()
  values?: Record<string, number | null>;

  @IsOptional()
  @IsDateString()
  createdAt?: string;

  /** «device» no se admite aquí: es solo para las bases, con su propio token. */
  @IsOptional()
  @IsIn(SESSION_SOURCES, { message: 'Origen no válido (manual o bluetooth)' })
  source?: string;

  /** Nombre del aparato Bluetooth; solo se guarda si el origen es bluetooth. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sourceName?: string;

  /** Qué aparato midió cada valor: `{ "glucose": "Contour" }`. Se valida en el servicio. */
  @IsOptional()
  @IsObject()
  sources?: Record<string, string>;

  /** Identificador generado en el dispositivo: reenviar el mismo registro no lo duplica. */
  @IsOptional()
  @IsUUID()
  clientId?: string;
}
