import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class LabResultDto {
  /** Medida que ya existe: de serie o propia, aunque esté archivada. */
  @ValidateIf((result: LabResultDto) => result.measure === undefined)
  @IsString()
  @MaxLength(40)
  key?: string;

  /** O una nueva, como al crearla en Ajustes. Se valida en el servicio. */
  @IsOptional()
  @IsObject()
  measure?: Record<string, unknown>;

  @IsNumber()
  value!: number;
}

export class LabResultsDto {
  @IsDateString()
  takenAt!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LabResultDto)
  results!: LabResultDto[];

  @IsBoolean()
  event!: boolean;

  /** Identificador generado en el dispositivo: reenviarlo no lo duplica. */
  @IsOptional()
  @IsUUID()
  clientId?: string;
}
