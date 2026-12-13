import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const DB_NAME = /^[a-z][a-z0-9_]{2,40}$/;

export class CreateManagedInstanceDto {
  @IsEnum(['SQLSERVER', 'POSTGRESQL', 'REDIS', 'OBJECT_STORAGE'])
  type!: 'SQLSERVER' | 'POSTGRESQL' | 'REDIS' | 'OBJECT_STORAGE';

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  host!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65_535)
  port!: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  adminUsername?: string;

  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(200)
  adminSecret?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacityMb!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  cpuCores?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  memoryMb?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  monthlyCostIrr?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  licenseInfo?: string;
}

export class CreateManagedAllocationDto {
  @IsOptional()
  @IsString()
  instanceId?: string;

  @IsString()
  @Matches(DB_NAME, { message: 'databaseName must be lowercase letters, digits and underscores' })
  databaseName!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quotaMb!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  priceIrr!: number;
}

export class AdminCreateManagedAllocationDto extends CreateManagedAllocationDto {
  @IsString()
  workspaceId!: string;
}

export class MigrateAllocationDto {
  @IsString()
  projectId!: string;

  @IsString()
  environmentId!: string;

  @IsString()
  backupId!: string;
}
