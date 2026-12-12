import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkspacesService } from './workspaces.service';
import { Public } from '../common/decorators/public.decorator';
import { CurrentAuth } from '../common/decorators/current.decorators';
import type { AuthContext } from '../auth/auth.types';

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Public()
  @Get(':token')
  preview(@Param('token') token: string) {
    return this.workspaces.previewInvitation(token);
  }

  @Post(':token/accept')
  accept(@CurrentAuth() auth: AuthContext, @Param('token') token: string) {
    return this.workspaces.acceptInvitation(auth.user.id, auth.user.email, token);
  }
}
