import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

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
