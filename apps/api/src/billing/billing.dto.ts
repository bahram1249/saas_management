import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trims = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class TopUpDto {
  // IRR minor units. Integer only; no floating point money.
  @IsInt()
  @Min(10_000)
  @Max(1_000_000_000)
  amountIrr!: number;

  @IsOptional()
  @Transform(trims)
  @IsString()
  @MinLength(8)
  @MaxLength(100)
  idempotencyKey?: string;
}

export class SimulatorCallbackDto {
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  ref!: string;

  @IsIn(['SUCCESS', 'FAILED'])
  status!: 'SUCCESS' | 'FAILED';

  @IsInt()
  exp!: number;

  @IsString()
  @MinLength(20)
  @MaxLength(300)
  signature!: string;
}

export class SubscribeDto {
  @IsString()
  planId!: string;

  @IsIn(['MONTHLY', 'ANNUAL'])
  interval!: 'MONTHLY' | 'ANNUAL';
}

export class ChangePlanDto {
  @IsString()
  planId!: string;

  @IsOptional()
  @IsIn(['MONTHLY', 'ANNUAL'])
  interval?: 'MONTHLY' | 'ANNUAL';
}

export class CancelSubscriptionDto {
  @IsOptional()
  @IsBoolean()
  immediate?: boolean;
}

export class ManualPaymentDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  amountIrr!: number;

  @IsOptional()
  @IsString()
  invoiceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;
}

export class RefundPaymentDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  amountIrr?: number;
}

export class CreatePlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  key!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  monthlyPriceIrr!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  annualPriceIrr!: number;

  @Type(() => Number)
  @IsInt()
  @Min(100)
  cpuMillicores!: number;

  @Type(() => Number)
  @IsInt()
  @Min(64)
  memoryMb!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  storageMb!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  backupMb!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  projectsLimit!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  servicesLimit!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  domainsLimit!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  membersLimit!: number;
}

export class UpdatePlanDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) name?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) monthlyPriceIrr?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) annualPriceIrr?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(100) cpuMillicores?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(64) memoryMb?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) storageMb?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) projectsLimit?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) servicesLimit?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) domainsLimit?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) membersLimit?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
