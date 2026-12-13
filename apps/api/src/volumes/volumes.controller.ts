import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { VolumesService } from './volumes.service';
import {
  AttachVolumeDto,
  CreateVolumeDto,
  ResizeVolumeDto,
  WriteVolumeFileDto,
} from './volumes.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('volumes')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/volumes')
export class VolumesController {
  constructor(private readonly volumes: VolumesService) {}

  @Get()
  list(@CurrentWorkspace() workspace: WorkspaceContext, @Query('serviceId') serviceId?: string) {
    return this.volumes.list(workspace.id, serviceId);
  }

  @MinRole('DEVELOPER')
  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateVolumeDto,
  ) {
    return this.volumes.create({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @MinRole('DEVELOPER')
  @Get(':volumeId/files/operations/:operationId')
  fileOperation(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
    @Param('operationId') operationId: string,
  ) {
    return this.volumes.fileOperation(
      { userId: auth.user.id, workspaceId: workspace.id },
      volumeId,
      operationId,
    );
  }

  @MinRole('DEVELOPER')
  @Get(':volumeId/files')
  listFiles(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
    @Query('path') path?: string,
  ) {
    return this.volumes.listFiles(
      { userId: auth.user.id, workspaceId: workspace.id },
      volumeId,
      path ?? '',
    );
  }

  @MinRole('DEVELOPER')
  @Get(':volumeId/files/download')
  readFile(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
    @Query('path') path: string,
  ) {
    return this.volumes.readFile(
      { userId: auth.user.id, workspaceId: workspace.id },
      volumeId,
      path ?? '',
    );
  }

  @MinRole('DEVELOPER')
  @Post(':volumeId/files')
  writeFile(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
    @Body() dto: WriteVolumeFileDto,
  ) {
    return this.volumes.writeFile(
      { userId: auth.user.id, workspaceId: workspace.id },
      volumeId,
      dto,
    );
  }

  @MinRole('DEVELOPER')
  @Delete(':volumeId/files')
  deleteFile(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
    @Query('path') path: string,
  ) {
    return this.volumes.deleteFile(
      { userId: auth.user.id, workspaceId: workspace.id },
      volumeId,
      path ?? '',
    );
  }

  @MinRole('DEVELOPER')
  @Post(':volumeId/resize')
  resize(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
    @Body() dto: ResizeVolumeDto,
  ) {
    return this.volumes.resize({ userId: auth.user.id, workspaceId: workspace.id }, volumeId, dto);
  }

  @MinRole('DEVELOPER')
  @Post(':volumeId/attach')
  attach(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
    @Body() dto: AttachVolumeDto,
  ) {
    return this.volumes.attach({ userId: auth.user.id, workspaceId: workspace.id }, volumeId, dto);
  }

  @MinRole('DEVELOPER')
  @Post(':volumeId/detach')
  detach(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
  ) {
    return this.volumes.detach({ userId: auth.user.id, workspaceId: workspace.id }, volumeId);
  }

  @MinRole('DEVELOPER')
  @Delete(':volumeId')
  remove(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('volumeId') volumeId: string,
  ) {
    return this.volumes.remove({ userId: auth.user.id, workspaceId: workspace.id }, volumeId);
  }
}
