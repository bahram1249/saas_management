import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

describe('In-app notifications', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let notifications: NotificationsService;
  let owner: Agent;
  let other: Agent;
  let workspaceId: string;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    notifications = app.get(NotificationsService);
    owner = agentFor(ctx);
    other = agentFor(ctx);
  });

  afterAll(async () => app.close());

  beforeEach(async () => {
    await resetDatabase(prisma);
    const registered = await registerUser(owner, { email: uniqueEmail('notify-owner') });
    workspaceId = registered.workspaceId;
  });

  it('deduplicates notifications and tracks unread state', async () => {
    const input = {
      workspaceId,
      type: 'SERVICE_UNHEALTHY' as const,
      dedupKey: 'service-failure:one',
      metadata: { serviceId: 'svc-1' },
    };
    expect(await notifications.notify(input)).toBe(true);
    expect(await notifications.notify(input)).toBe(false);

    const list = await owner.get(`/api/workspaces/${workspaceId}/notifications`).expect(200);
    expect(list.body.unread).toBe(1);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].titleKey).toBe('notification.SERVICE_UNHEALTHY.title');

    await post(
      owner,
      `/api/workspaces/${workspaceId}/notifications/${list.body.items[0].id}/read`,
      {},
    ).expect(200);
    const after = await owner.get(`/api/workspaces/${workspaceId}/notifications`).expect(200);
    expect(after.body.unread).toBe(0);
    expect(after.body.items[0].readAt).toBeTruthy();
  });

  it('rate-limits a notification type to 20 per hour', async () => {
    for (let index = 0; index < 25; index += 1) {
      await notifications.notify({
        workspaceId,
        type: 'STORAGE_WARNING',
        dedupKey: `storage-${index}`,
      });
    }
    const list = await owner
      .get(`/api/workspaces/${workspaceId}/notifications?limit=100`)
      .expect(200);
    expect(list.body.items).toHaveLength(20);
  });

  it('marks all read and enforces workspace tenancy', async () => {
    await notifications.notify({ workspaceId, type: 'MAINTENANCE', dedupKey: 'maint-1' });
    await notifications.notify({ workspaceId, type: 'MAINTENANCE', dedupKey: 'maint-2' });
    await post(owner, `/api/workspaces/${workspaceId}/notifications/read-all`, {}).expect(200);
    const list = await owner.get(`/api/workspaces/${workspaceId}/notifications`).expect(200);
    expect(list.body.unread).toBe(0);

    await other.get(`/api/workspaces/${workspaceId}/notifications`).expect(401);
  });
});
