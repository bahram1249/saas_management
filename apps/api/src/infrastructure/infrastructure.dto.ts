import { Transform } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ServerRole } from '@prisma/client';

export const SERVER_ROLES: ServerRole[] = [
  'APPLICATION',
  'DATABASE',
  'BUILD',
  'BACKUP',
  'DEDICATED',
];
const HOSTNAME_PATTERN = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateServerDto {
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @Matches(HOSTNAME_PATTERN, { message: 'hostname must be a DNS name without scheme or path' })
  hostname!: string;

  @IsInt()
  @Min(1)
  @Max(256)
  cpuCores!: number;

  @IsInt()
  @Min(512)
  @Max(1_048_576)
  memoryMb!: number;

  @IsInt()
  @Min(1024)
  @Max(100_000_000)
  diskMb!: number;

  @IsArray()
  @IsIn(SERVER_ROLES, { each: true })
  roles!: ServerRole[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(48, { each: true })
  labels?: string[];

  @IsOptional()
  @IsIn(['amd64', 'arm64'])
  arch?: string;

  @IsOptional()
  @Transform(trims)
  @IsString()
  @MaxLength(120)
  os?: string;
}

export class UpdateServerDto {
  @IsOptional()
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsBoolean()
  maintenanceMode?: boolean;

  @IsOptional()
  @IsArray()
  @IsIn(SERVER_ROLES, { each: true })
  roles?: ServerRole[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(48, { each: true })
  labels?: string[];
}

export class CreateEnrollmentTokenDto {
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(120)
  ttlMinutes?: number;
}
