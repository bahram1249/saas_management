import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { EnvironmentKind } from '@prisma/client';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export class CreateProjectDto {
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(SLUG_PATTERN, { message: 'slug must be lowercase letters, numbers and dashes' })
  slug?: string;

  @IsOptional()
  @Transform(trims)
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateProjectDto {
  @IsOptional()
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @Transform(trims)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsString()
  @Matches(SLUG_PATTERN, { message: 'slug must be lowercase letters, numbers and dashes' })
  slug?: string;
}

export class CreateEnvironmentDto {
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(SLUG_PATTERN)
  slug?: string;

  @IsOptional()
  @IsEnum(EnvironmentKind)
  kind?: EnvironmentKind;
}

export class UpdateEnvironmentDto {
  @IsOptional()
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsEnum(EnvironmentKind)
  kind?: EnvironmentKind;
}
