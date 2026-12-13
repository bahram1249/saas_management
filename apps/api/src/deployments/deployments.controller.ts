import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DeploymentsService } from './deployments.service';
import { CreateDeploymentDto } from './deployments.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('deployments')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/projects/:projectId/services/:serviceId/deployments')
export class DeploymentsController {
  constructor(private readonly deployments: DeploymentsService) {}

  @Get()
  list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.deployments.list(workspace.id, projectId, serviceId);
  }

  @MinRole('DEVELOPER')
  @Post(':deploymentId/rollback')
  rollback(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Param('deploymentId') deploymentId: string,
  ) {
    return this.deployments.rollback(
      { userId: auth.user.id, workspaceId: workspace.id },
      projectId,
      serviceId,
      deploymentId,
    );
  }

  @Get(':deploymentId')
  detail(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Param('deploymentId') deploymentId: string,
  ) {
    return this.deployments.detail(workspace.id, projectId, serviceId, deploymentId);
  }

  @MinRole('DEVELOPER')
  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: CreateDeploymentDto,
  ) {
    return this.deployments.create(
      { userId: auth.user.id, workspaceId: workspace.id },
      projectId,
      serviceId,
      dto,
    );
  }
}
