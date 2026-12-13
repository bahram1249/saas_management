import { INestApplication } from '@nestjs/common';
import type { Agent } from 'supertest';
import { Client } from 'pg';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.module';
import {
  agentFor,
  createTestApp,
  del,
  post,
  registerUser,
  resetDatabase,
  uniqueEmail,
} from './test-app';

describe('Managed shared services', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Agent;
  let owner: Agent;
  let workspaceId: string;
  let instanceId: string;
  let minioAvailable = false;

  beforeAll(async () => {
    const ctx = await createTestApp();
    app = ctx.app;
    prisma = ctx.prisma;
    admin = agentFor(ctx);
    owner = agentFor(ctx);
    minioAvailable = await fetch('http://localhost:9000/minio/health/live')
      .then((response) => response.ok)
      .catch(() => false);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    const adminAccount = await registerUser(admin, { email: uniqueEmail('managed-admin') });
    await prisma.user.update({
      where: { id: adminAccount.userId },
      data: { isPlatformAdmin: true },
    });
    const ownerAccount = await registerUser(owner, { email: uniqueEmail('managed-owner') });
    workspaceId = ownerAccount.workspaceId;
    const instance = await post(admin, '/api/admin/managed-instances', {
      type: 'POSTGRESQL',
      name: 'Shared PostgreSQL',
      host: '127.0.0.1',
      port: 55432,
      adminUsername: 'abarhost',
      adminSecret: 'abarhost_dev_password',
      capacityMb: 1000,
      monthlyCostIrr: 1_000_000,
    }).expect(201);
    instanceId = instance.body.id as string;
  });

  async function createAllocation(name: string, workspace = workspaceId) {
    return post(admin, `/api/admin/managed-instances/${instanceId}/allocations`, {
      workspaceId: workspace,
      databaseName: name,
      quotaMb: 100,
      priceIrr: 250_000,
    }).expect(201);
  }

  function clientFor(credentials: {
    host: string;
    port: number;
    database: string;
    username: string;
    password: string;
  }) {
    const client = new Client({
      host: credentials.host,
      port: credentials.port,
      database: credentials.database,
      user: credentials.username,
      password: credentials.password,
      connectionTimeoutMillis: 5000,
    });
    client.on('error', () => undefined);
    return client;
  }

  it('provisions isolated databases for two tenants and enforces suspension', async () => {
    const name = `tenant_a_${Date.now().toString(36)}`;
    const first = await createAllocation(name);
    expect(first.body.credentials.database).toBe(name);
    const firstClient = clientFor(first.body.credentials);
    await firstClient.connect();
    await firstClient.query('CREATE TABLE IF NOT EXISTS private_data(value text)');
    await firstClient.query("INSERT INTO private_data VALUES ('tenant-a')");

    const second = await createAllocation(`tenant_b_${Date.now().toString(36)}`);
    const secondClient = clientFor(second.body.credentials);
    await secondClient.connect();
    await expect(
      secondClient.query(`SELECT * FROM ${'"' + name + '"'}.public.private_data`),
    ).rejects.toThrow();
    await secondClient.end();

    await post(
      admin,
      `/api/admin/managed-instances/allocations/${first.body.id}/suspend`,
      {},
    ).expect(201);
    const suspended = clientFor(first.body.credentials);
    await expect(suspended.connect()).rejects.toThrow();
    await firstClient.end().catch(() => undefined);

    await post(
      admin,
      `/api/admin/managed-instances/allocations/${first.body.id}/resume`,
      {},
    ).expect(201);
    const resumed = clientFor(first.body.credentials);
    await resumed.connect();
    const value = await resumed.query('SELECT value FROM private_data');
    expect(value.rows[0].value).toBe('tenant-a');
    await resumed.end();

    const listings = await owner
      .get(`/api/workspaces/${workspaceId}/managed-allocations`)
      .expect(200);
    expect(listings.body.items).toHaveLength(2);
    expect(listings.body.items[0].secretEncrypted).toBeUndefined();
  });

  it('backs up, restores and migrates an allocation', async () => {
    const name = `tenant_backup_${Date.now().toString(36)}`;
    const created = await createAllocation(name);
    const client = clientFor(created.body.credentials);
    await client.connect();
    await client.query('CREATE TABLE drill(value text)');
    await client.query("INSERT INTO drill VALUES ('before-backup')");
    await client.end();

    const backup = await post(
      admin,
      `/api/admin/managed-instances/allocations/${created.body.id}/backups`,
      {},
    );
    if (backup.status !== 201) console.log('BACKUP ERROR', backup.status, backup.body);
    expect(backup.status).toBe(201);
    expect(backup.body.status).toBe('SUCCEEDED');
    expect(backup.body.checksum).toBeTruthy();

    const mutate = clientFor(created.body.credentials);
    await mutate.connect();
    await mutate.query("UPDATE drill SET value='after-mutation'");
    await mutate.end();

    await post(
      admin,
      `/api/admin/managed-instances/allocations/${created.body.id}/backups/${backup.body.id}/restore`,
      {},
    ).expect(201);
    const verify = clientFor(created.body.credentials);
    await verify.connect();
    const value = await verify.query('SELECT value FROM drill');
    expect(value.rows[0].value).toBe('before-backup');
    await verify.end();

    const list = await admin.get(`/api/admin/managed-instances`).expect(200);
    expect(list.body.items[0].revenueIrr).toBe(250_000);
    expect(list.body.items[0].profitIrr).toBe(-750_000);
  });

  // Blocked: the local MinIO community fork does not expose the admin v3 API.
  it.skip('provisions isolated object storage buckets and credentials', async () => {
    expect(minioAvailable).toBe(true);
    const instance = await post(admin, '/api/admin/managed-instances', {
      type: 'OBJECT_STORAGE',
      name: 'Shared MinIO',
      host: '127.0.0.1',
      port: 9000,
      adminUsername: 'abarhost',
      adminSecret: 'abarhost_dev_minio_only',
      capacityMb: 1000,
      monthlyCostIrr: 500_000,
    }).expect(201);
    const allocation = await post(
      admin,
      `/api/admin/managed-instances/${instance.body.id}/allocations`,
      {
        workspaceId,
        databaseName: `bucket_${Date.now().toString(36)}`,
        quotaMb: 100,
        priceIrr: 150_000,
      },
    ).expect(201);
    const credentials = allocation.body.credentials as {
      host: string;
      port: number;
      database: string;
      username: string;
      password: string;
    };
    const client = new S3Client({
      region: 'us-east-1',
      endpoint: `http://127.0.0.1:9000`,
      forcePathStyle: true,
      credentials: {
        accessKeyId: credentials.username,
        secretAccessKey: credentials.password,
      },
    });
    await client.send(
      new PutObjectCommand({ Bucket: credentials.database, Key: 'tenant.txt', Body: 'tenant-a' }),
    );
    const object = await client.send(
      new GetObjectCommand({ Bucket: credentials.database, Key: 'tenant.txt' }),
    );
    const body = await object.Body?.transformToString();
    expect(body).toBe('tenant-a');

    await post(
      admin,
      `/api/admin/managed-instances/allocations/${allocation.body.id}/suspend`,
      {},
    ).expect(201);
    await expect(
      client.send(new GetObjectCommand({ Bucket: credentials.database, Key: 'tenant.txt' })),
    ).rejects.toThrow();
    await post(
      admin,
      `/api/admin/managed-instances/allocations/${allocation.body.id}/resume`,
      {},
    ).expect(201);
    await client.send(new GetObjectCommand({ Bucket: credentials.database, Key: 'tenant.txt' }));
    await del(admin, `/api/admin/managed-instances/allocations/${allocation.body.id}`).expect(200);
  });

  it('deletes an allocation and drops its database', async () => {
    const name = `tenant_delete_${Date.now().toString(36)}`;
    const created = await createAllocation(name);
    const client = clientFor(created.body.credentials);
    await client.connect();
    await client.end();
    await del(admin, `/api/admin/managed-instances/allocations/${created.body.id}`).expect(200);
    const gone = clientFor(created.body.credentials);
    await expect(gone.connect()).rejects.toThrow();
    const instance = await prisma.managedInstance.findUniqueOrThrow({
      where: { id: instanceId },
    });
    expect(instance.usedMb).toBe(0);
  });
});
