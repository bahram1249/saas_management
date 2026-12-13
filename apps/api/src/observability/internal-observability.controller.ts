import { Controller, Headers, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public } from '../common/decorators/public.decorator';
import { AppException, ErrorCodes } from '../common/app-exception';
import { ObservabilityService } from './observability.service';

@Public()
@Controller('internal')
export class InternalObservabilityController {
  constructor(
    private readonly observability: ObservabilityService,
    private readonly config: ConfigService,
  ) {}

  private authorize(token: string | undefined): void {
    const expected = this.config.get<string>('INTERNAL_JOBS_TOKEN') ?? '';
    if (!expected || token !== expected) {
      throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Invalid internal job token', 401);
    }
  }

  @Post('alerts/evaluate')
  evaluate(@Headers('x-internal-token') token: string | undefined) {
    this.authorize(token);
    return this.observability.evaluateAlerts();
  }
}
