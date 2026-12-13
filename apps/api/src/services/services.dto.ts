import { Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';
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
import { ServiceKind } from '@prisma/client';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const IMAGE_PATTERN = /^[a-z0-9][a-z0-9._/-]*(?::[A-Za-z0-9._-]+)?(?:@sha256:[a-f0-9]{64})?$/;

export class CreateServiceDto {
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsEnum(ServiceKind)
  kind?: ServiceKind;

  @Transform(trims)
  @IsString()
  @MaxLength(300)
  @Matches(IMAGE_PATTERN, { message: 'image must be a valid Docker image reference' })
  image!: string;

  @IsInt()
  @Min(100)
  @Max(32_000)
  cpuMillicores!: number;

  @IsInt()
  @Min(64)
  @Max(65_536)
  memoryMb!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65_535)
  internalPort?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^\/[A-Za-z0-9._~\-/?=&%]*$/, { message: 'healthPath must start with /' })
  healthPath?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9_][A-Za-z0-9_-]{0,31}$/, {
    message: 'runAsUser must be a user name or numeric uid',
  })
  runAsUser?: string;
}

export class SetExposureDto {
  @IsBoolean()
  publiclyExposed!: boolean;
}
