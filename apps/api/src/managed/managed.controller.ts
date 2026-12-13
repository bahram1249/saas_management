import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';
import { ManagedService } from './managed.service';

@ApiTags('managed')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/managed-allocations')
export class ManagedController {
  constructor(private readonly managed: ManagedService) {}

  @Get()
  list(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.managed.listAllocations(workspace.id);
  }

  @MinRole('DEVELOPER')
  @Post(':allocationId/backups')
  createBackup(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('allocationId') allocationId: string,
  ) {
    return this.managed.createAllocationBackup(
      { userId: auth.user.id, workspaceId: workspace.id },
      allocationId,
    );
  }

  @Get(':allocationId/backups')
  backups(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('allocationId') allocationId: string,
  ) {
    return this.managed.listAllocationBackups(
      { userId: '', workspaceId: workspace.id },
      allocationId,
    );
  }

  @MinRole('DEVELOPER')
  @Post(':allocationId/backups/:backupId/restore')
  restore(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('allocationId') allocationId: string,
    @Param('backupId') backupId: string,
  ) {
    return this.managed.restoreAllocationBackup(
      { userId: auth.user.id, workspaceId: workspace.id },
      allocationId,
      backupId,
    );
  }
}
