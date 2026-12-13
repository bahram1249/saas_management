import { Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('notifications')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query('limit') limit?: string,
  ) {
    return this.notifications.list(workspace.id, auth.user.id, Number(limit) || 30);
  }

  @MinRole('VIEWER')
  @Post(':notificationId/read')
  @HttpCode(200)
  markRead(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('notificationId') notificationId: string,
  ) {
    return this.notifications.markRead(workspace.id, auth.user.id, notificationId);
  }

  @MinRole('VIEWER')
  @Post('read-all')
  @HttpCode(200)
  markAllRead(@CurrentAuth() auth: AuthContext, @CurrentWorkspace() workspace: WorkspaceContext) {
    return this.notifications.markAllRead(workspace.id, auth.user.id);
  }
}
