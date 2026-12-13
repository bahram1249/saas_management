import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { EnvVarScope, EnvVarType } from '@prisma/client';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateVariableDto {
  @IsEnum(EnvVarScope)
  scope!: EnvVarScope;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  scopeId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z_][A-Z0-9_]{0,127}$/, {
    message: 'key must start with a letter/underscore and contain A-Z, 0-9, _',
  })
  key!: string;

  @IsString()
  @MaxLength(16384)
  value!: string;

  @IsOptional()
  @IsEnum(EnvVarType)
  type?: EnvVarType;

  @IsOptional()
  @IsBoolean()
  isProtected?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  referenceServiceId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Z_][A-Z0-9_]{0,127}$/)
  referenceKey?: string;
}

export class UpdateVariableDto {
  @IsOptional()
  @IsString()
  @MaxLength(16384)
  value?: string;

  @IsOptional()
  @IsEnum(EnvVarType)
  type?: EnvVarType;

  @IsOptional()
  @IsBoolean()
  isProtected?: boolean;
}

export class ImportVariablesDto {
  @IsEnum(EnvVarScope)
  scope!: EnvVarScope;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  scopeId!: string;

  @IsString()
  @MaxLength(131072)
  content!: string;
}
