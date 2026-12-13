import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ServicesService } from './services.service';
import { CreateServiceDto, SetExposureDto } from './services.dto';
import { CreateFromTemplateDto } from '../templates/templates.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('services')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/projects/:projectId')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  private actor(auth: AuthContext, workspace: WorkspaceContext) {
    return { userId: auth.user.id, workspaceId: workspace.id };
  }

  @Get('services')
  list(@CurrentWorkspace() workspace: WorkspaceContext, @Param('projectId') projectId: string) {
    return this.services.list(workspace.id, projectId);
  }

  @Get('services/:serviceId')
  detail(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.services.detail(workspace.id, projectId, serviceId);
  }

  @MinRole('DEVELOPER')
  @Post('environments/:environmentId/services/from-template')
  createFromTemplate(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('environmentId') environmentId: string,
    @Body() dto: CreateFromTemplateDto,
  ) {
    return this.services.createFromTemplate(
      this.actor(auth, workspace),
      projectId,
      environmentId,
      dto,
    );
  }

  @MinRole('DEVELOPER')
  @Post('environments/:environmentId/services')
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('environmentId') environmentId: string,
    @Body() dto: CreateServiceDto,
  ) {
    return this.services.create(this.actor(auth, workspace), projectId, environmentId, dto);
  }

  @MinRole('VIEWER')
  @Get('services/:serviceId/connection')
  connection(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.services.connectionInfo(workspace.id, projectId, serviceId);
  }

  @MinRole('DEVELOPER')
  @Patch('services/:serviceId/exposure')
  exposure(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Body() dto: SetExposureDto,
  ) {
    return this.services.setExposure(
      this.actor(auth, workspace),
      projectId,
      serviceId,
      dto.publiclyExposed,
    );
  }

  @MinRole('DEVELOPER')
  @Post('services/:serviceId/apply-config')
  applyConfig(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.services.applyConfig(this.actor(auth, workspace), projectId, serviceId);
  }

  @MinRole('DEVELOPER')
  @Post('services/:serviceId/start')
  start(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.services.act(this.actor(auth, workspace), projectId, serviceId, 'start');
  }

  @MinRole('DEVELOPER')
  @Post('services/:serviceId/stop')
  stop(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.services.act(this.actor(auth, workspace), projectId, serviceId, 'stop');
  }

  @MinRole('DEVELOPER')
  @Post('services/:serviceId/restart')
  restart(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.services.act(this.actor(auth, workspace), projectId, serviceId, 'restart');
  }

  @MinRole('DEVELOPER')
  @Post('services/:serviceId/delete')
  remove(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.services.act(this.actor(auth, workspace), projectId, serviceId, 'delete');
  }
}
