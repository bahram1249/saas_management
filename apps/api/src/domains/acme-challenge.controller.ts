import { Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { AcmeService } from './acme.service';

@Public()
@Controller('acme-challenge')
export class AcmeChallengeController {
  constructor(private readonly acme: AcmeService) {}

  @Get(':token')
  challenge(@Param('token') token: string, @Res() response: Response) {
    const value = /^[A-Za-z0-9_-]{1,128}$/.test(token) ? this.acme.challengeValue(token) : null;
    if (!value) {
      response.status(404).type('text/plain').send('not found');
      return;
    }
    response.status(200).type('text/plain').send(value);
  }
}
