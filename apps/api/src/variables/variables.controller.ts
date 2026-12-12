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
import { EnvVarScope } from '@prisma/client';
import { VariablesService } from './variables.service';
import { CreateVariableDto, ImportVariablesDto, UpdateVariableDto } from './variables.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('variables')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/variables')
export class VariablesController {
  constructor(private readonly variables: VariablesService) {}

  @Get()
  list(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Query('scope') scope?: string,
    @Query('scopeId') scopeId?: string,
  ) {
    const validScope =
      scope === 'PROJECT' || scope === 'ENVIRONMENT' || scope === 'SERVICE'
        ? (scope as EnvVarScope)
        : undefined;
    return this.variables.list(workspace.id, validScope, scopeId);
  }

  @MinRole('DEVELOPER')
  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CreateVariableDto,
  ) {
    return this.variables.create({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @MinRole('DEVELOPER')
  @Post('import')
  import(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: ImportVariablesDto,
  ) {
    return this.variables.import({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @MinRole('DEVELOPER')
  @Patch(':variableId')
  update(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('variableId') variableId: string,
    @Body() dto: UpdateVariableDto,
  ) {
    return this.variables.update(
      { userId: auth.user.id, workspaceId: workspace.id },
      variableId,
      dto,
    );
  }

  @MinRole('DEVELOPER')
  @Delete(':variableId')
  remove(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('variableId') variableId: string,
  ) {
    return this.variables.remove({ userId: auth.user.id, workspaceId: workspace.id }, variableId);
  }
}
