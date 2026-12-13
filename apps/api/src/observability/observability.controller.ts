import { Body, Controller, Delete, Get, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';
import { ObservabilityService } from './observability.service';
import { CreateAlertDto } from './observability.dto';

@ApiTags('observability')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/projects/:projectId/services/:serviceId')
export class ObservabilityController {
  constructor(private readonly observability: ObservabilityService) {}

  private actor(auth: AuthContext, workspace: WorkspaceContext) {
    return { userId: auth.user.id, workspaceId: workspace.id };
  }

  @Get('logs')
  logs(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Query('query') query?: string,
    @Query('limit') limit?: string,
  ) {
    return this.observability.listLogs(
      workspace.id,
      projectId,
      serviceId,
      query,
      Number(limit ?? 300),
    );
  }

  @MinRole('DEVELOPER')
  @Post('logs/fetch')
  fetchLogs(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Body() body: { tail?: number },
  ) {
    return this.observability.fetchLogs(
      this.actor(auth, workspace),
      projectId,
      serviceId,
      Number(body?.tail ?? 300),
    );
  }

  @Get('logs/loki')
  loki(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Query('query') query?: string,
  ) {
    return this.observability.queryLoki(workspace.id, projectId, serviceId, query ?? '');
  }

  @MinRole('VIEWER')
  @Get('logs/download')
  async download(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Res() response: Response,
  ) {
    const text = await this.observability.downloadLogs(workspace.id, projectId, serviceId);
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="service-${serviceId}-logs.txt"`,
    );
    response.send(text);
  }

  @Get('metrics')
  metrics(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
    @Query('minutes') minutes?: string,
  ) {
    return this.observability.metrics(workspace.id, projectId, serviceId, Number(minutes ?? 60));
  }

  @MinRole('DEVELOPER')
  @Post('metrics/fetch')
  fetchMetrics(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.observability.fetchMetrics(this.actor(auth, workspace), projectId, serviceId);
  }

  @MinRole('DEVELOPER')
  @Post('terminal/sessions')
  createTerminal(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('projectId') projectId: string,
    @Param('serviceId') serviceId: string,
  ) {
    return this.observability.createTerminalSession(
      this.actor(auth, workspace),
      projectId,
      serviceId,
    );
  }

  @MinRole('DEVELOPER')
  @Delete('terminal/sessions/:sessionId')
  closeTerminal(@CurrentAuth() auth: AuthContext, @Param('sessionId') sessionId: string) {
    return this.observability.closeTerminal(sessionId, auth.user.id);
  }
}

@ApiTags('observability')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/alerts')
export class AlertsController {
  constructor(private readonly observability: ObservabilityService) {}

  @Get()
  list(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.observability.listAlerts(workspace.id);
  }

  @MinRole('ADMIN')
  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateAlertDto,
  ) {
    return this.observability.createAlert({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @MinRole('ADMIN')
  @Delete(':alertId')
  remove(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('alertId') alertId: string,
  ) {
    return this.observability.removeAlert(
      { userId: auth.user.id, workspaceId: workspace.id },
      alertId,
    );
  }
}
