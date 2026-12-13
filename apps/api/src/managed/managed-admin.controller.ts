import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PlatformAdminGuard } from '../common/platform-admin.guard';
import { CurrentAuth } from '../common/decorators/current.decorators';
import type { AuthContext } from '../auth/auth.types';
import { ManagedService } from './managed.service';
import {
  AdminCreateManagedAllocationDto,
  CreateManagedInstanceDto,
  MigrateAllocationDto,
} from './managed.dto';

@ApiTags('admin')
@UseGuards(PlatformAdminGuard)
@Controller('admin/managed-instances')
export class ManagedAdminController {
  constructor(private readonly managed: ManagedService) {}

  @Get()
  list() {
    return this.managed.listInstances();
  }

  @Post()
  create(@Body() dto: CreateManagedInstanceDto) {
    return this.managed.createInstance(dto);
  }

  @Patch(':instanceId/status')
  status(
    @Param('instanceId') instanceId: string,
    @Body() body: { status: 'ONLINE' | 'DEGRADED' | 'OFFLINE' | 'MAINTENANCE' },
  ) {
    return this.managed.updateInstanceStatus(instanceId, body.status);
  }

  @Delete(':instanceId')
  remove(@Param('instanceId') instanceId: string) {
    return this.managed.deleteInstance(instanceId);
  }

  @Post(':instanceId/allocations')
  createAllocation(
    @Param('instanceId') instanceId: string,
    @Body() dto: AdminCreateManagedAllocationDto,
  ) {
    return this.managed.createAllocation({ workspaceId: dto.workspaceId }, { ...dto, instanceId });
  }

  private adminActor(auth: AuthContext) {
    return { userId: auth.user.id, workspaceId: '' };
  }

  @Post('allocations/:allocationId/suspend')
  suspend(@CurrentAuth() auth: AuthContext, @Param('allocationId') allocationId: string) {
    return this.managed.suspendAllocation(this.adminActor(auth), allocationId);
  }

  @Post('allocations/:allocationId/resume')
  resume(@CurrentAuth() auth: AuthContext, @Param('allocationId') allocationId: string) {
    return this.managed.resumeAllocation(this.adminActor(auth), allocationId);
  }

  @Delete('allocations/:allocationId')
  removeAllocation(@CurrentAuth() auth: AuthContext, @Param('allocationId') allocationId: string) {
    return this.managed.deleteAllocation(this.adminActor(auth), allocationId);
  }

  @Post('allocations/:allocationId/backups')
  createBackup(@CurrentAuth() auth: AuthContext, @Param('allocationId') allocationId: string) {
    return this.managed.createAllocationBackup(this.adminActor(auth), allocationId);
  }

  @Get('allocations/:allocationId/backups')
  backups(@CurrentAuth() auth: AuthContext, @Param('allocationId') allocationId: string) {
    return this.managed.listAllocationBackups(this.adminActor(auth), allocationId);
  }

  @Post('allocations/:allocationId/backups/:backupId/restore')
  restore(
    @CurrentAuth() auth: AuthContext,
    @Param('allocationId') allocationId: string,
    @Param('backupId') backupId: string,
  ) {
    return this.managed.restoreAllocationBackup(this.adminActor(auth), allocationId, backupId);
  }

  @Post('allocations/:allocationId/migrate')
  migrate(
    @CurrentAuth() auth: AuthContext,
    @Param('allocationId') allocationId: string,
    @Body() dto: MigrateAllocationDto,
  ) {
    return this.managed.migrateAllocationAsAdmin(auth.user.id, allocationId, dto);
  }
}
