import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateAlertDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  serviceId?: string;

  @IsEnum(['CPU_PERCENT', 'MEMORY_PERCENT'])
  metric!: 'CPU_PERCENT' | 'MEMORY_PERCENT';

  @IsEnum(['ABOVE', 'BELOW'])
  comparator!: 'ABOVE' | 'BELOW';

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  threshold!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1440)
  windowMinutes!: number;
}
