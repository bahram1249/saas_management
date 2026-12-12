import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DomainsService } from './domains.service';
import { CreateDomainDto } from './domains.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('domains')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/domains')
export class DomainsController {
  constructor(private readonly domains: DomainsService) {}

  @Get()
  list(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.domains.list(workspace.id);
  }

  @MinRole('DEVELOPER')
  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateDomainDto,
  ) {
    return this.domains.create({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @MinRole('DEVELOPER')
  @Post(':domainId/verify')
  verify(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('domainId') domainId: string,
  ) {
    return this.domains.verify({ userId: auth.user.id, workspaceId: workspace.id }, domainId);
  }

  @MinRole('ADMIN')
  @Delete(':domainId')
  remove(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('domainId') domainId: string,
  ) {
    return this.domains.remove({ userId: auth.user.id, workspaceId: workspace.id }, domainId);
  }
}
