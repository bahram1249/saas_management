import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkspacesService } from './workspaces.service';
import {
  CreateWorkspaceDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
  UpdateWorkspaceDto,
} from './workspaces.dto';
import { AuthService } from '../auth/auth.service';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { AuditService } from '../audit/audit.service';

@ApiTags('workspaces')
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly authService: AuthService,
  ) {}

  @Get()
  async list(@CurrentAuth() auth: AuthContext) {
    return { items: await this.authService.listWorkspaces(auth.user.id) };
  }

  @Post()
  async create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateWorkspaceDto) {
    return this.workspaces.create(auth.user.id, dto);
  }
}

@ApiTags('workspaces')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId')
export class WorkspaceDetailController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly audit: AuditService,
  ) {}

  private actor(auth: AuthContext, workspace: WorkspaceContext) {
    return { userId: auth.user.id, workspaceId: workspace.id, role: workspace.role };
  }

  @Get()
  detail(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.workspaces.detail(workspace.id, workspace.role);
  }

  @MinRole('ADMIN')
  @Patch()
  update(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    return this.workspaces.update(this.actor(auth, workspace), dto);
  }

  @Get('members')
  members(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.workspaces.members(workspace.id);
  }

  @MinRole('ADMIN')
  @Patch('members/:userId')
  changeRole(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('userId') userId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.workspaces.changeRole(this.actor(auth, workspace), userId, dto.role);
  }

  @MinRole('ADMIN')
  @Delete('members/:userId')
  removeMember(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('userId') userId: string,
  ) {
    return this.workspaces.removeMember(this.actor(auth, workspace), userId);
  }

  @MinRole('ADMIN')
  @Get('invitations')
  invitations(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.workspaces.listInvitations(workspace.id);
  }

  @MinRole('ADMIN')
  @Post('invitations')
  invite(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: InviteMemberDto,
  ) {
    return this.workspaces.invite(this.actor(auth, workspace), dto.email, dto.role);
  }

  @MinRole('ADMIN')
  @Delete('invitations/:invitationId')
  revokeInvitation(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('invitationId') invitationId: string,
  ) {
    return this.workspaces.revokeInvitation(this.actor(auth, workspace), invitationId);
  }

  @Get('audit')
  async auditEvents(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
  ) {
    const take = Math.min(Math.max(Number(limit) || 20, 1), 100);
    return this.audit.list(workspace.id, take, cursor);
  }
}
