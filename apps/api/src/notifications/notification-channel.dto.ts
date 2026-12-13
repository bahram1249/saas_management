import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateNotificationChannelDto {
  @IsEnum(['EMAIL', 'WEBHOOK', 'SMS'])
  type!: 'EMAIL' | 'WEBHOOK' | 'SMS';

  @IsString()
  @MinLength(3)
  @MaxLength(2048)
  target!: string;
}
