import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiTokensService } from './api-tokens.service';
import { CreateTokenDto } from './api-tokens.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('api-tokens')
@UseGuards(WorkspaceAccessGuard)
@MinRole('ADMIN')
@Controller('workspaces/:workspaceId/tokens')
export class ApiTokensController {
  constructor(private readonly tokens: ApiTokensService) {}

  @Get()
  list(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.tokens.list(workspace.id);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateTokenDto,
  ) {
    return this.tokens.create(
      { userId: auth.user.id, workspaceId: workspace.id },
      { name: dto.name, expiresInDays: dto.expiresInDays, scopes: dto.scopes },
    );
  }

  @Delete(':tokenId')
  revoke(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('tokenId') tokenId: string,
  ) {
    return this.tokens.revoke({ userId: auth.user.id, workspaceId: workspace.id }, tokenId);
  }
}
