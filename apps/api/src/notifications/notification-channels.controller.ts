import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';
import { NotificationDeliveryService } from './notification-delivery.service';
import { CreateNotificationChannelDto } from './notification-channel.dto';

@ApiTags('notifications')
@UseGuards(WorkspaceAccessGuard)
@MinRole('ADMIN')
@Controller('workspaces/:workspaceId/notification-channels')
export class NotificationChannelsController {
  constructor(private readonly delivery: NotificationDeliveryService) {}

  @Get()
  list(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.delivery.list(workspace.id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateNotificationChannelDto,
  ) {
    return this.delivery.create({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @Delete(':channelId')
  remove(@CurrentWorkspace() workspace: WorkspaceContext, @Param('channelId') channelId: string) {
    return this.delivery.remove(workspace.id, channelId);
  }
}
