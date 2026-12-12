import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AgentContext } from './agent.types';

export const CurrentAgent = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AgentContext => {
    const request = ctx.switchToHttp().getRequest<Request>();
    if (!request.agentContext) throw new Error('Agent context missing');
    return request.agentContext;
  },
);
