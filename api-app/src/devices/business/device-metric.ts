import {
  IsBoolean,
  IsDateString,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Una medición enviada por una base. Cada una del lote se valida por separado. */
export class DeviceMetricDto {
  @IsUUID()
  clientId!: string;

  @IsDateString()
  createdAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sourceName?: string;

  /** Dirección Bluetooth del aparato, para saber si sus avisos están en pausa. No se guarda. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  address?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+\/\d+$/)
  bloodPressure?: string;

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

  /** Medidas de serie nuevas (glucosa, temperatura…): `{ "glucose": 104 }`. */
  @IsOptional()
  @IsObject()
  values?: Record<string, number>;

  /** De un aparato que lee sin parar (la banda): solo avisa con `alert`. */
  @IsOptional()
  @IsBoolean()
  continuous?: boolean;

  /** La base ha visto el pulso fuera de rango de forma sostenida. */
  @IsOptional()
  @IsBoolean()
  alert?: boolean;
}
