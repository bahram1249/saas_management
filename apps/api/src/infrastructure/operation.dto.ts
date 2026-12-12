import { IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class ProbeServerDto {
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class OperationResultDto {
  @IsIn(['SUCCEEDED', 'FAILED'])
  status!: 'SUCCEEDED' | 'FAILED';

  @IsOptional()
  @IsObject()
  result?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  errorCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  errorMessage?: string;
}
