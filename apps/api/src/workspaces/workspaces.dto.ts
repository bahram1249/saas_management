import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { WorkspaceRole } from '@prisma/client';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lowers = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export class CreateWorkspaceDto {
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @Matches(SLUG_PATTERN, { message: 'slug must be lowercase letters, numbers and dashes' })
  slug?: string;
}

export class UpdateWorkspaceDto {
  @IsOptional()
  @Transform(trims)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(SLUG_PATTERN, { message: 'slug must be lowercase letters, numbers and dashes' })
  slug?: string;
}

export class InviteMemberDto {
  @Transform(lowers)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn(['ADMIN', 'DEVELOPER', 'VIEWER'])
  role!: WorkspaceRole;
}

export class UpdateMemberRoleDto {
  @IsEnum(WorkspaceRole)
  role!: WorkspaceRole;
}
