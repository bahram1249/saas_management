import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const MOUNT = /^\/(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._/-]+$/;
const FORBIDDEN = /^\/(?:etc|proc|sys|dev|bin|sbin|lib|lib64|boot|root)(?:\/|$)|^\/(?:$)/;

function validMount(value: string): boolean {
  return MOUNT.test(value) && !FORBIDDEN.test(value);
}

export class CreateVolumeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  serviceId!: string;

  @Transform(trims)
  @IsString()
  @Matches(NAME, { message: 'name must be lowercase letters, numbers and dashes' })
  name!: string;

  @IsInt()
  @Min(64)
  @Max(1_048_576)
  sizeMb!: number;

  @Transform(trims)
  @IsString()
  @MaxLength(300)
  @Matches(MOUNT, { message: 'mountPath must be an absolute safe path' })
  mountPath!: string;

  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;
}

export class ResizeVolumeDto {
  @IsInt()
  @Min(64)
  @Max(1_048_576)
  sizeMb!: number;
}

export class AttachVolumeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  serviceId!: string;

  @Transform(trims)
  @IsString()
  @MaxLength(300)
  @Matches(MOUNT, { message: 'mountPath must be an absolute safe path' })
  mountPath!: string;

  @IsOptional()
  @IsBoolean()
  readOnly?: boolean;
}

export { validMount };

export class WriteVolumeFileDto {
  @Transform(trims)
  @IsString()
  @MaxLength(500)
  path!: string;

  @IsString()
  @MaxLength(1_500_000)
  contentBase64!: string;
}
