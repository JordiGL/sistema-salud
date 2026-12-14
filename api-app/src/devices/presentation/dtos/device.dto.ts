import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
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

export class DeviceNameDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

export class PauseDto {
  /** 0 quita la pausa. Como mucho, 8 horas. */
  @IsInt()
  @Min(0)
  @Max(480)
  minutes!: number;
}

/** Lote de una base. Cada medición se valida por separado (ver DevicesService). */
export class DeviceBatchDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  measurements!: object[];
}

export class DeviceMetricDto {
  @IsUUID()
  clientId!: string;

  @IsDateString()
  createdAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sourceName?: string;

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

  /** La base ha visto el pulso fuera de rango de forma sostenida. */
  @IsOptional()
  @IsBoolean()
  alert?: boolean;
}

export class HeartbeatDto {
  @IsOptional()
  @IsDateString()
  lastReadingAt?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  battery?: number;
}
