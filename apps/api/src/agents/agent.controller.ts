import { Body, Controller, Get, HttpCode, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AgentService } from './agent.service';
import { DeploymentsService } from '../deployments/deployments.service';
import { AgentHeartbeatDto, EnrollAgentDto } from './agent.dto';
import { Public } from '../common/decorators/public.decorator';
import { AgentAuthGuard } from './agent-auth.guard';
import { CurrentAgent } from './current-agent.decorator';
import type { AgentContext } from './agent.types';
import { OperationResultDto } from '../infrastructure/operation.dto';
import { RoutingService } from '../routing/routing.service';

@ApiTags('agent')
@Public()
@Controller('agent')
export class AgentEnrollmentController {
  constructor(
    private readonly agents: AgentService,
    private readonly deployments: DeploymentsService,
  ) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('enroll')
  enroll(@Body() dto: EnrollAgentDto) {
    return this.agents.enroll(dto);
  }
}

@ApiTags('agent')
@Public()
@UseGuards(AgentAuthGuard)
@Controller('agent')
export class AgentGatewayController {
  constructor(
    private readonly agents: AgentService,
    private readonly deployments: DeploymentsService,
    private readonly routing: RoutingService,
  ) {}

  @Get('routes')
  routes(@CurrentAgent() agent: AgentContext) {
    return this.routing.routesForAgent(agent.serverId);
  }

  @Post('heartbeat')
  @HttpCode(200)
  heartbeat(@CurrentAgent() agent: AgentContext, @Body() dto: AgentHeartbeatDto) {
    return this.agents.heartbeat(agent, dto);
  }

  @Get('services/:serviceId/container-config')
  containerConfig(@CurrentAgent() agent: AgentContext, @Param('serviceId') serviceId: string) {
    return this.agents.containerConfig(agent.serverId, serviceId);
  }

  @Get('deployments/:deploymentId/source')
  async deploymentSource(
    @CurrentAgent() agent: AgentContext,
    @Param('deploymentId') deploymentId: string,
    @Res() response: Response,
  ) {
    const source = await this.deployments.sourceForAgent(agent.serverId, deploymentId);
    response.setHeader('Content-Type', 'application/gzip');
    response.setHeader('Content-Length', String(source.length));
    response.send(source);
  }

  @Get('operations/next')
  async nextOperation(
    @CurrentAgent() agent: AgentContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    const operation = await this.agents.nextOperation(agent.serverId);
    if (!operation) {
      response.status(204);
      return;
    }
    return operation;
  }

  @Post('operations/:operationId/result')
  @HttpCode(200)
  result(
    @CurrentAgent() agent: AgentContext,
    @Param('operationId') operationId: string,
    @Body() dto: OperationResultDto,
  ) {
    return this.agents.recordResult(agent.serverId, operationId, dto);
  }
}
