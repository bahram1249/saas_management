export interface AgentContext {
  agentId: string;
  serverId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      agentContext?: AgentContext;
    }
  }
}
