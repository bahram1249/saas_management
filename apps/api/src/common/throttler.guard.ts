import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * The integration suite creates many accounts from one loopback address, so
 * rate limiting is disabled only when explicitly requested for tests.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  override canActivate(context: ExecutionContext): Promise<boolean> {
    if (process.env.THROTTLE_DISABLED === 'true') {
      return Promise.resolve(true);
    }
    return super.canActivate(context);
  }
}
