import { Injectable } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { IncomingMessage } from 'node:http';
import type { WebSocket as WsSocket, WebSocketServer as WsServer } from 'ws';
import { ObservabilityService } from './observability.service';

interface TerminalSocket extends WsSocket {
  terminalSession?: {
    id: string;
    workspaceId: string;
    serviceId: string;
    userId: string;
    expiresAt: Date;
    service: { serverId: string | null; containerId: string | null; name: string };
  };
}

@Injectable()
@WebSocketGateway({ path: '/ws/terminal' })
export class TerminalGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: WsServer;

  constructor(private readonly observability: ObservabilityService) {}

  async handleConnection(client: TerminalSocket, request: IncomingMessage): Promise<void> {
    try {
      const url = new URL(request.url ?? '', 'http://localhost');
      const sessionId = url.searchParams.get('session') ?? '';
      const token = url.searchParams.get('token') ?? '';
      const session = await this.observability.authorizeTerminal(sessionId, token);
      client.terminalSession = session;
      client.send(JSON.stringify({ type: 'ready', expiresAt: session.expiresAt.toISOString() }));
      const timer = setTimeout(
        () => {
          try {
            client.send(JSON.stringify({ type: 'expired' }));
            client.close(1008, 'session expired');
          } catch {
            // The socket may already be closed.
          }
        },
        Math.max(0, session.expiresAt.getTime() - Date.now()),
      );
      client.on('close', () => clearTimeout(timer));
      client.on('message', (raw) => {
        void this.handleMessage(client, raw.toString());
      });
    } catch {
      client.close(1008, 'unauthorized');
    }
  }

  private async handleMessage(client: TerminalSocket, raw: string): Promise<void> {
    const session = client.terminalSession;
    if (!session || session.expiresAt.getTime() <= Date.now()) {
      client.send(JSON.stringify({ type: 'expired' }));
      client.close(1008, 'session expired');
      return;
    }
    let message: { type?: string; data?: string; cols?: number; rows?: number };
    try {
      message = JSON.parse(raw) as typeof message;
    } catch {
      client.send(JSON.stringify({ type: 'error', message: 'invalid message' }));
      return;
    }
    if (message.type === 'resize') {
      client.send(
        JSON.stringify({
          type: 'resized',
          cols: Math.min(Math.max(Number(message.cols ?? 80), 20), 300),
          rows: Math.min(Math.max(Number(message.rows ?? 24), 5), 100),
        }),
      );
      return;
    }
    if (message.type === 'close') {
      await this.observability.closeTerminal(session.id, session.userId);
      client.close(1000, 'closed');
      return;
    }
    if (message.type !== 'input' || typeof message.data !== 'string') {
      client.send(JSON.stringify({ type: 'error', message: 'unsupported message' }));
      return;
    }
    const command = message.data.trim();
    if (!command) {
      client.send(JSON.stringify({ type: 'prompt' }));
      return;
    }
    try {
      const result = await this.observability.executeTerminalCommand(session, command);
      client.send(
        JSON.stringify({
          type: 'output',
          data: result.output,
          exitCode: result.exitCode,
        }),
      );
    } catch (error) {
      client.send(
        JSON.stringify({
          type: 'error',
          message: error instanceof Error ? error.message : 'command failed',
        }),
      );
    }
  }
}
