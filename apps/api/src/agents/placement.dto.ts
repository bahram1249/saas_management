import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ServerRole } from '@prisma/client';

export class EligibleServersQuery {
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(128_000)
  cpuMillicores!: number;

  @Type(() => Number)
  @IsInt()
  @Min(64)
  @Max(8_388_608)
  memoryMb!: number;

  @IsOptional()
  @IsIn(['APPLICATION', 'DATABASE', 'BUILD', 'BACKUP', 'DEDICATED'])
  role?: ServerRole;
}
