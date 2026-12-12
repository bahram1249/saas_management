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
import { InfrastructureService } from './infrastructure.service';
import { CreateEnrollmentTokenDto, CreateServerDto, UpdateServerDto } from './infrastructure.dto';
import { ProbeServerDto } from './operation.dto';
import { PlacementService } from '../agents/placement.service';
import { EligibleServersQuery } from '../agents/placement.dto';
import { PlatformAdminGuard } from '../common/platform-admin.guard';
import { CurrentAuth } from '../common/decorators/current.decorators';
import type { AuthContext } from '../auth/auth.types';

@ApiTags('admin-infrastructure')
@UseGuards(PlatformAdminGuard)
@Controller('admin/servers')
export class AdminServersController {
  constructor(
    private readonly infrastructure: InfrastructureService,
    private readonly placement: PlacementService,
  ) {}

  @Get()
  list() {
    return this.infrastructure.list();
  }

  @Get('eligible')
  async eligible(@Query() query: EligibleServersQuery) {
    return { items: await this.placement.eligible(query) };
  }

  @Post()
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateServerDto) {
    return this.infrastructure.create({ userId: auth.user.id }, dto);
  }

  @Get(':serverId')
  detail(@Param('serverId') serverId: string) {
    return this.infrastructure.detail(serverId);
  }

  @Patch(':serverId')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('serverId') serverId: string,
    @Body() dto: UpdateServerDto,
  ) {
    return this.infrastructure.update({ userId: auth.user.id }, serverId, dto);
  }

  @Delete(':serverId')
  remove(@CurrentAuth() auth: AuthContext, @Param('serverId') serverId: string) {
    return this.infrastructure.remove({ userId: auth.user.id }, serverId);
  }

  @Post(':serverId/enrollment-tokens')
  enrollmentToken(
    @CurrentAuth() auth: AuthContext,
    @Param('serverId') serverId: string,
    @Body() dto: CreateEnrollmentTokenDto,
  ) {
    return this.infrastructure.createEnrollmentToken(
      { userId: auth.user.id },
      serverId,
      dto.ttlMinutes,
    );
  }

  @Post(':serverId/revoke-agent')
  revokeAgent(@CurrentAuth() auth: AuthContext, @Param('serverId') serverId: string) {
    return this.infrastructure.revokeAgent({ userId: auth.user.id }, serverId);
  }

  @Post(':serverId/probe')
  probe(
    @CurrentAuth() auth: AuthContext,
    @Param('serverId') serverId: string,
    @Body() _dto: ProbeServerDto,
  ) {
    return this.infrastructure.probe({ userId: auth.user.id }, serverId);
  }
}

@ApiTags('admin-infrastructure')
@UseGuards(PlatformAdminGuard)
@Controller('admin/operations')
export class AdminOperationsController {
  constructor(private readonly infrastructure: InfrastructureService) {}

  @Get()
  list() {
    return this.infrastructure.operations();
  }
}
