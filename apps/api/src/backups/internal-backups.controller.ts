import { Controller, Headers, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public } from '../common/decorators/public.decorator';
import { AppException, ErrorCodes } from '../common/app-exception';
import { BackupsService } from './backups.service';

@Public()
@Controller('internal/backups')
export class InternalBackupsController {
  constructor(
    private readonly backups: BackupsService,
    private readonly config: ConfigService,
  ) {}

  private authorize(token: string | undefined): void {
    const expected = this.config.get<string>('INTERNAL_JOBS_TOKEN') ?? '';
    if (!expected || token !== expected) {
      throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Invalid internal job token', 401);
    }
  }

  @Post('run-due')
  runDue(@Headers('x-internal-token') token: string | undefined) {
    this.authorize(token);
    return this.backups.runDuePolicies();
  }

  @Post('process-restores')
  processRestores(@Headers('x-internal-token') token: string | undefined) {
    this.authorize(token);
    return this.backups.processPendingRestores();
  }
}
