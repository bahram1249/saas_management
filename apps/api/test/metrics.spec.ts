import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { agentFor, createTestApp } from './test-app';

describe('Prometheus metrics', () => {
  let app: INestApplication;
  let agent: Agent;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    agent = agentFor(ctx);
  });

  afterAll(async () => {
    await app.close();
  });

  it('exposes control-plane counters without requiring authentication', async () => {
    await agent.get('/api/health').expect(200);
    const response = await agent.get('/api/metrics').expect(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.text).toContain('abarhost_http_requests_total');
    expect(response.text).toContain('abarhost_http_request_duration_seconds');
    expect(response.text).toContain('abarhost_process_cpu_user_seconds_total');
    expect(response.text).not.toContain('workspaceId');
    expect(response.text).not.toContain('owner@');
  });
});
