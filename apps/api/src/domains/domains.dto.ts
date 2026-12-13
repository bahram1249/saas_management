import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lowers = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

// ASCII FQDN with at least two labels; a leading * requests a wildcard.
// IDN domains must be punycoded by the client.
const FQDN = /^(\*\.)?(?=.{4,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+\.?$/;

export class CreateDomainDto {
  @Transform(lowers)
  @IsString()
  @MinLength(4)
  @MaxLength(253)
  @Matches(FQDN, { message: 'fqdn must be a valid lowercase domain name' })
  fqdn!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  serviceId?: string;
}

export class UploadCertificateDto {
  @IsString()
  @MinLength(100)
  @MaxLength(30_000)
  certPem!: string;

  @IsString()
  @MinLength(100)
  @MaxLength(30_000)
  keyPem!: string;
}
