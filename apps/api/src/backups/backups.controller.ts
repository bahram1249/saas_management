import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';
import { BackupsService } from './backups.service';
import { UpsertBackupPolicyDto } from './backups.dto';

@ApiTags('backups')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/projects/:projectId/services/:serviceId/backups')
export class BackupsController {
  constructor(private readonly backups: BackupsService) {}

  private actor(auth: AuthContext, workspace: WorkspaceContext) {
    return { userId: auth.user.id, workspaceId: workspace.id };
  }

  @Get()
  list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.backups.list(workspace.id, projectId, serviceId);
  }

  @MinRole('DEVELOPER')
  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.backups.create(this.actor(auth, workspace), projectId, serviceId);
  }

  @MinRole('DEVELOPER')
  @Post(':backupId/restore')
  restore(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Param('backupId') backupId: string,
  ) {
    return this.backups.restore(this.actor(auth, workspace), projectId, serviceId, backupId);
  }

  @MinRole('DEVELOPER')
  @Post(':backupId/restore-new')
  restoreNew(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Param('backupId') backupId: string,
  ) {
    return this.backups.restoreToNew(this.actor(auth, workspace), projectId, serviceId, backupId);
  }

  @Get('policy')
  policy(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.backups.getPolicy(workspace.id, projectId, serviceId);
  }

  @MinRole('ADMIN')
  @Put('policy')
  upsertPolicy(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: UpsertBackupPolicyDto,
  ) {
    return this.backups.upsertPolicy(this.actor(auth, workspace), projectId, serviceId, dto);
  }
}
