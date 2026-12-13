import { Type } from 'class-transformer';
import { IsBoolean, IsInt, Max, Min } from 'class-validator';

export class UpsertBackupPolicyDto {
  @IsBoolean()
  enabled!: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(168)
  intervalHours!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  retentionDays!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  maxBackups!: number;
}
