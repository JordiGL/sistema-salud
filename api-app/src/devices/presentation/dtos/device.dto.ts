import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  PERIPHERAL_TYPES,
  type PeripheralType,
} from '../../business/peripherals.js';

export class DeviceNameDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

export class PairDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  code!: string;
}

export class AutoUpdateDto {
  @IsBoolean()
  enabled!: boolean;
}

export class PauseDto {
  @IsBoolean()
  paused!: boolean;
}

/** Lote de una base. Cada medición se valida por separado (ver DevicesService). */
export class DeviceBatchDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  measurements!: object[];
}

export class SeenDto {
  /** Las bases sin actualizar no lo envían: solo veían bandas. */
  @IsOptional()
  @IsIn(PERIPHERAL_TYPES)
  type?: PeripheralType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  address!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

/** La batería de un dispositivo, leída por la base. */
export class BatteryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  address!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @IsInt()
  @Min(0)
  @Max(100)
  level!: number;
}

/** El aparato que se añade: la dirección de uno que la base ve, o un texto. */
export class AddPeripheralDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name?: string;

  @ValidateIf((dto: AddPeripheralDto) => dto.name === undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  address?: string;
}

/** El resultado de la última orden (actualizar o reiniciar) que atendió la base. */
export class LastOrderDto {
  @IsIn(['update', 'restart'])
  kind!: 'update' | 'restart';

  /** La fecha de la orden, tal como llegó en la configuración. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  at!: string;

  @IsBoolean()
  ok!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  version?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  message?: string;
}

/** El programa de la base: qué versión lleva y si hay otra. */
export class SoftwareDto {
  /** La app del móvil (MEJORAS-31) o una placa ESP32 (MEJORAS-33). */
  @IsOptional()
  @IsIn(['android', 'esp32'])
  platform?: 'android' | 'esp32';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  version?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  available?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => LastOrderDto)
  last?: LastOrderDto;

  /** Su red «Vitalai base» lleva contraseña. */
  @IsOptional()
  @IsBoolean()
  wifiPassword?: boolean;

  /** La contraseña de esa red, si es suya y no sale del token. */
  @IsOptional()
  @Matches(/^[a-hjkmnp-z]{12}$/)
  networkPassword?: string;
}

export class HeartbeatDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SeenDto)
  nearby?: SeenDto[];

  @IsOptional()
  @IsDateString()
  lastReadingAt?: string;

  /** Solo las bases sin actualizar: la batería de su banda. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  battery?: number;

  /** La batería de cada dispositivo que la informa. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => BatteryDto)
  batteries?: BatteryDto[];

  /** Las bases sin actualizar no lo envían. */
  @IsOptional()
  @ValidateNested()
  @Type(() => SoftwareDto)
  software?: SoftwareDto;
}
