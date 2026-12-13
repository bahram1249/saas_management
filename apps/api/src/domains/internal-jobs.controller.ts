import { Controller, Headers, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public } from '../common/decorators/public.decorator';
import { AppException, ErrorCodes } from '../common/app-exception';
import { CertificatesService } from './certificates.service';

@Public()
@Controller('internal')
export class InternalJobsController {
  constructor(
    private readonly certificates: CertificatesService,
    private readonly config: ConfigService,
  ) {}

  @Post('certificates/renew')
  renew(@Headers('x-internal-token') token: string | undefined) {
    const expected = this.config.get<string>('INTERNAL_JOBS_TOKEN') ?? '';
    if (!expected || token !== expected) {
      throw new AppException(ErrorCodes.UNAUTHENTICATED, 'Invalid internal job token', 401);
    }
    return this.certificates.renewExpiring();
  }
}
