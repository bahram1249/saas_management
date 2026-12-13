import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface LogLine {
  stream?: string;
  line?: string;
  timestamp?: string;
}

@Injectable()
export class LokiService {
  private readonly logger = new Logger(LokiService.name);

  constructor(private readonly config: ConfigService) {}

  private baseUrl(): string | null {
    const url = this.config.get<string>('LOKI_URL');
    return url ? url.replace(/\/$/, '') : null;
  }

  enabled(): boolean {
    return this.baseUrl() !== null;
  }

  async push(workspaceId: string, serviceId: string, lines: LogLine[]): Promise<void> {
    const base = this.baseUrl();
    if (!base || lines.length === 0) return;
    const values = lines
      .filter((line) => typeof line.line === 'string')
      .map((line) => {
        const timestamp = line.timestamp ? new Date(line.timestamp).getTime() : Date.now();
        return [
          String(timestamp * 1_000_000),
          `${line.stream === 'stderr' ? '!' : '·'} ${line.line}`,
        ];
      });
    if (values.length === 0) return;
    try {
      const response = await fetch(`${base}/loki/api/v1/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          streams: [
            {
              stream: {
                job: 'abarhost-workload',
                workspace_id: workspaceId,
                service_id: serviceId,
              },
              values,
            },
          ],
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        this.logger.warn(`Loki push returned HTTP ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(
        `Loki push failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async query(serviceId: string, query: string, limit = 200) {
    const base = this.baseUrl();
    if (!base) return { enabled: false, items: [] };
    const selector = `{job="abarhost-workload",service_id="${serviceId.replace(/"/g, '')}"}${
      query ? ` |= ${JSON.stringify(query)}` : ''
    }`;
    const end = Date.now();
    const start = end - 60 * 60 * 1000;
    const params = new URLSearchParams({
      query: selector,
      limit: String(Math.min(Math.max(limit, 1), 1000)),
      start: String(start * 1_000_000),
      end: String(end * 1_000_000),
    });
    const response = await fetch(`${base}/loki/api/v1/query_range?${params.toString()}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return { enabled: true, items: [], error: `Loki returned HTTP ${response.status}` };
    }
    const payload = (await response.json()) as {
      data?: { result?: Array<{ values?: Array<[string, string]> }> };
    };
    const items = (payload.data?.result ?? [])
      .flatMap((stream) => stream.values ?? [])
      .map(([timestamp, line]) => ({ timestamp: new Date(Number(timestamp) / 1_000_000), line }))
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return { enabled: true, items };
  }
}
