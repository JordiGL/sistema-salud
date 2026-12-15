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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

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

export class PeripheralDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  address!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

/** La banda elegida para una base; null quita la elección. */
export class BandDto {
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  address!: string | null;
}

export class HeartbeatDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PeripheralDto)
  nearby?: PeripheralDto[];

  @IsOptional()
  @IsDateString()
  lastReadingAt?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  battery?: number;
}
