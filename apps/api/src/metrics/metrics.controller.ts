import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { Public } from '../common/decorators/public.decorator';
import { MetricsService } from './metrics.service';

function tokenMatches(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  async scrape(@Req() request: Request): Promise<string> {
    if (this.config.get<boolean>('METRICS_ENABLED') !== true) {
      throw new NotFoundException();
    }
    const expected = this.config.get<string>('METRICS_TOKEN');
    if (expected) {
      const provided = request.headers['x-metrics-token'];
      if (typeof provided !== 'string' || !tokenMatches(provided, expected)) {
        throw new UnauthorizedException();
      }
    }
    return this.metrics.render();
  }
}
