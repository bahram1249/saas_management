import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ServiceKind } from '@prisma/client';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateTemplateDto {
  @Transform(trims)
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9-]{1,48}$/)
  key!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsEnum(ServiceKind)
  category!: ServiceKind;

  @IsString()
  @MaxLength(500)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  icon?: string;

  @IsArray()
  versions!: unknown[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  dockerImage?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  defaultPort?: number;

  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(32000)
  defaultCpuMillicores?: number;

  @IsOptional()
  @IsInt()
  @Min(64)
  @Max(65536)
  defaultMemoryMb?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  defaultStorageMb?: number;

  @IsOptional()
  @IsObject()
  configSchema?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  licensing?: string;
}

export class UpdateTemplateDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  versions?: unknown[];

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsObject()
  configSchema?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  licensing?: string;
}

export class CreateFromTemplateDto {
  @IsString()
  templateKey!: string;

  @IsString()
  version!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(32000)
  cpuMillicores?: number;

  @IsOptional()
  @IsInt()
  @Min(64)
  @Max(65536)
  memoryMb?: number;
}
