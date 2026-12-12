import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import {
  CreateEnvironmentDto,
  CreateProjectDto,
  UpdateEnvironmentDto,
  UpdateProjectDto,
} from './projects.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import { MinRole } from '../common/decorators/min-role.decorator';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('projects')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  private actor(auth: AuthContext, workspace: WorkspaceContext) {
    return { userId: auth.user.id, workspaceId: workspace.id };
  }

  @Get()
  list(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.projects.list(workspace.id);
  }

  @MinRole('DEVELOPER')
  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projects.create(this.actor(auth, workspace), dto);
  }

  @Get(':projectId')
  detail(@CurrentWorkspace() workspace: WorkspaceContext, @Param('projectId') projectId: string) {
    return this.projects.detail(workspace.id, projectId);
  }

  @MinRole('DEVELOPER')
  @Patch(':projectId')
  update(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(this.actor(auth, workspace), projectId, dto);
  }

  @MinRole('DEVELOPER')
  @Delete(':projectId')
  delete(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
  ) {
    return this.projects.delete(this.actor(auth, workspace), projectId);
  }

  @Get(':projectId/environments')
  environments(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
  ) {
    return this.projects.environments(workspace.id, projectId);
  }

  @MinRole('DEVELOPER')
  @Post(':projectId/environments')
  createEnvironment(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Body() dto: CreateEnvironmentDto,
  ) {
    return this.projects.createEnvironment(this.actor(auth, workspace), projectId, dto);
  }

  @MinRole('DEVELOPER')
  @Patch(':projectId/environments/:environmentId')
  updateEnvironment(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('environmentId') environmentId: string,
    @Body() dto: UpdateEnvironmentDto,
  ) {
    return this.projects.updateEnvironment(
      this.actor(auth, workspace),
      projectId,
      environmentId,
      dto,
    );
  }

  @MinRole('DEVELOPER')
  @Delete(':projectId/environments/:environmentId')
  deleteEnvironment(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('environmentId') environmentId: string,
  ) {
    return this.projects.deleteEnvironment(this.actor(auth, workspace), projectId, environmentId);
  }
}
