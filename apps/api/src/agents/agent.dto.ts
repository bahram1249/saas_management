import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class AgentCapabilitiesDto {
  @IsInt()
  @Min(1)
  @Max(1024)
  cpuCores!: number;

  @IsInt()
  @Min(512)
  @Max(8_388_608)
  memoryMb!: number;

  @IsInt()
  @Min(1024)
  @Max(1_000_000_000)
  diskMb!: number;

  @IsIn(['amd64', 'arm64'])
  arch!: string;

  @IsString()
  @MaxLength(120)
  os!: string;

  @IsString()
  @MaxLength(40)
  agentVersion!: string;

  @IsOptional()
  @IsIn(['unsupported', 'xfs-project', 'loopback-ext4'])
  quotaBackend?: string;
}

export class EnrollAgentDto {
  @IsInt()
  @Min(1)
  @Max(10)
  protocolVersion!: number;

  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token!: string;

  @IsOptional()
  @IsString()
  @MaxLength(253)
  hostname?: string;

  @ValidateNested()
  @Type(() => AgentCapabilitiesDto)
  capabilities!: AgentCapabilitiesDto;
}

export class ContainerReportDto {
  @IsString()
  @MaxLength(80)
  serviceId!: string;

  @IsString()
  @MaxLength(100)
  containerId!: string;

  @IsIn(['running', 'exited', 'created', 'restarting', 'paused', 'dead', 'removing'])
  state!: string;

  @IsBoolean()
  oomKilled!: boolean;

  @IsInt()
  @Min(0)
  @Max(255)
  exitCode!: number;

  @IsInt()
  @Min(0)
  @Max(100000)
  restartCount!: number;

  @IsOptional()
  @IsIn(['starting', 'healthy', 'unhealthy', 'none'])
  health?: string;
}

export class AgentHeartbeatDto {
  @IsString()
  @MaxLength(40)
  agentVersion!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => AgentCapabilitiesDto)
  capabilities?: AgentCapabilitiesDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ContainerReportDto)
  containers?: ContainerReportDto[];
}
