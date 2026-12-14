import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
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
