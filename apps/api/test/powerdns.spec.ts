import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PowerDnsProvider } from '../src/domains/acme.service';

describe('PowerDnsProvider', () => {
  let server: Server;
  let baseUrl = '';
  const requests: Array<{ method?: string; url?: string; body: string; apiKey?: string }> = [];

  beforeAll(async () => {
    server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => {
        body += chunk;
      });
      request.on('end', () => {
        requests.push({
          method: request.method,
          url: request.url,
          body,
          apiKey: request.headers['x-api-key'] as string | undefined,
        });
        response.writeHead(204).end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('no port');
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('creates and removes TXT records through the PowerDNS API', async () => {
    const provider = new PowerDnsProvider(baseUrl, 'secret-key', 'example.test');
    await provider.create('_acme-challenge.app.example.test', 'token-value');
    await provider.remove('_acme-challenge.app.example.test', '');

    expect(requests).toHaveLength(2);
    expect(requests[0].method).toBe('PATCH');
    expect(requests[0].url).toBe('/api/v1/servers/localhost/zones/example.test');
    expect(requests[0].apiKey).toBe('secret-key');
    const first = JSON.parse(requests[0].body) as {
      rrsets: Array<{ name: string; type: string; records: Array<{ content: string }> }>;
    };
    expect(first.rrsets[0].name).toBe('_acme-challenge.app.example.test.');
    expect(first.rrsets[0].type).toBe('TXT');
    expect(first.rrsets[0].records[0].content).toBe('"token-value"');
    const second = JSON.parse(requests[1].body) as {
      rrsets: Array<{ records: unknown[] }>;
    };
    expect(second.rrsets[0].records).toHaveLength(0);
  });
});
