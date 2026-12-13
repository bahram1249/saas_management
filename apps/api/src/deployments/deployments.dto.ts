import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateDeploymentDto {
  @IsString()
  @MinLength(20)
  @MaxLength(11_500_000)
  sourceBase64!: string;

  @IsOptional()
  @Transform(trims)
  @IsString()
  @MaxLength(120)
  sourceName?: string;
}
