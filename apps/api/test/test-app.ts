import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request, { Agent } from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { PrismaService } from '../src/prisma/prisma.module';

export const TEST_ORIGIN = 'http://localhost:3000';

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  server: unknown;
}

process.env.THROTTLE_DISABLED = 'true';

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, app.get(ConfigService));
  await app.init();
  return {
    app,
    prisma: app.get(PrismaService),
    server: app.getHttpServer(),
  };
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "User", "Workspace", "Plan", "Operation", "InfrastructureServer", "ManagedInstance", "ServiceTemplate" CASCADE',
  );
}

export function agentFor(ctx: TestContext): Agent {
  return request.agent(ctx.server as never);
}

export function post(agent: Agent, path: string, body: unknown) {
  return agent
    .post(path)
    .set('Origin', TEST_ORIGIN)
    .send(body as object);
}

export function put(agent: Agent, path: string, body: unknown) {
  return agent
    .put(path)
    .set('Origin', TEST_ORIGIN)
    .send(body as object);
}

export function patch(agent: Agent, path: string, body: unknown) {
  return agent
    .patch(path)
    .set('Origin', TEST_ORIGIN)
    .send(body as object);
}

export function del(agent: Agent, path: string) {
  return agent.delete(path).set('Origin', TEST_ORIGIN);
}

export async function registerUser(
  agent: Agent,
  input: { email: string; name?: string; password?: string },
): Promise<{ userId: string; workspaceId: string; cookie: string }> {
  const password = input.password ?? 'AbarHost!2345';
  const response = await post(agent, '/api/auth/register', {
    name: input.name ?? 'Test User',
    email: input.email,
    password,
  }).expect(201);
  const cookies = response.headers['set-cookie'];
  const cookie = Array.isArray(cookies) ? cookies[0] : (cookies ?? '');
  const body = response.body as { user: { id: string }; workspaces: Array<{ id: string }> };
  return {
    userId: body.user.id,
    workspaceId: body.workspaces[0]?.id ?? '',
    cookie,
  };
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.test`;
}
