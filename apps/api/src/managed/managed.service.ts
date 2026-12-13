import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { gzipSync, gunzipSync } from 'node:zlib';
import { Client } from 'pg';
import { PrismaService } from '../prisma/prisma.module';
import { EncryptionService } from '../security/encryption.service';
import { BackupStorageService } from '../backups/backup-storage.service';
import { MinioAdminService } from './minio-admin.service';
import { AppException, ErrorCodes } from '../common/app-exception';
import { randomToken } from '../common/security';
import { ServicesService } from '../services/services.service';

interface Actor {
  userId: string;
  workspaceId: string;
}

@Injectable()
export class ManagedService {
  private readonly logger = new Logger(ManagedService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryption: EncryptionService,
    private readonly storage: BackupStorageService,
    private readonly minio: MinioAdminService,
    private readonly services: ServicesService,
    private readonly config: ConfigService,
  ) {}

  private quoteIdentifier(value: string): string {
    return `"${value.replaceAll('"', '""')}"`;
  }

  private async adminClient(instance: {
    host: string;
    port: number;
    adminUsername: string | null;
    adminSecretEncrypted: string;
    type: string;
  }): Promise<Client> {
    const database = instance.type === 'SQLSERVER' ? 'master' : 'postgres';
    const client = new Client({
      host: instance.host,
      port: instance.port,
      user: instance.adminUsername ?? 'postgres',
      password: this.encryption.decrypt(instance.adminSecretEncrypted),
      database,
      connectionTimeoutMillis: 5000,
    });
    await client.connect();
    return client;
  }

  async listInstances() {
    const instances = await this.prisma.managedInstance.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        allocations: {
          select: {
            id: true,
            workspaceId: true,
            databaseName: true,
            quotaMb: true,
            priceIrr: true,
            status: true,
            migratedToServiceId: true,
            createdAt: true,
          },
        },
      },
    });
    return {
      items: instances.map((instance) => {
        const revenue = instance.allocations
          .filter((allocation) => allocation.status === 'ACTIVE')
          .reduce((sum, allocation) => sum + Number(allocation.priceIrr), 0);
        return {
          ...instance,
          adminSecretEncrypted: undefined,
          monthlyCostIrr: instance.monthlyCostIrr?.toString() ?? null,
          utilizationPercent:
            instance.capacityMb > 0 ? Math.round((instance.usedMb / instance.capacityMb) * 100) : 0,
          revenueIrr: revenue,
          profitIrr: revenue - Number(instance.monthlyCostIrr ?? 0n),
          allocations: instance.allocations.map((allocation) => ({
            ...allocation,
            priceIrr: allocation.priceIrr.toString(),
          })),
        };
      }),
    };
  }

  async createInstance(input: {
    type: 'SQLSERVER' | 'POSTGRESQL' | 'REDIS' | 'OBJECT_STORAGE';
    name: string;
    host: string;
    port: number;
    adminUsername?: string;
    adminSecret?: string;
    capacityMb: number;
    cpuCores?: number;
    memoryMb?: number;
    monthlyCostIrr?: number;
    licenseInfo?: string;
  }) {
    const secret = input.adminSecret ?? randomToken(24);
    const instance = await this.prisma.managedInstance.create({
      data: {
        type: input.type,
        name: input.name,
        host: input.host,
        port: input.port,
        status: 'ONLINE',
        adminUsername: input.adminUsername ?? (input.type === 'SQLSERVER' ? 'sa' : 'postgres'),
        adminSecretEncrypted: this.encryption.encrypt(secret),
        capacityMb: input.capacityMb,
        cpuCores: input.cpuCores ?? null,
        memoryMb: input.memoryMb ?? null,
        monthlyCostIrr: input.monthlyCostIrr ? BigInt(input.monthlyCostIrr) : null,
        licenseInfo: input.licenseInfo ?? null,
        endpoint: `${input.host}:${input.port}`,
      },
    });
    return {
      ...instance,
      adminSecretEncrypted: undefined,
      monthlyCostIrr: instance.monthlyCostIrr?.toString() ?? null,
    };
  }

  async updateInstanceStatus(
    instanceId: string,
    status: 'ONLINE' | 'DEGRADED' | 'OFFLINE' | 'MAINTENANCE',
  ) {
    return this.prisma.managedInstance.update({
      where: { id: instanceId },
      data: { status },
      select: { id: true, status: true },
    });
  }

  async deleteInstance(instanceId: string) {
    const count = await this.prisma.managedAllocation.count({
      where: { instanceId, status: { not: 'DELETED' } },
    });
    if (count > 0) {
      throw new AppException(
        ErrorCodes.CONFLICT,
        'Delete all active allocations before removing the instance',
        409,
      );
    }
    await this.prisma.managedInstance.delete({ where: { id: instanceId } });
    return { ok: true };
  }

  private async reserveCapacity(instanceId: string, quotaMb: number) {
    const instance = await this.prisma.managedInstance.findUnique({
      where: { id: instanceId },
      select: {
        id: true,
        status: true,
        capacityMb: true,
        usedMb: true,
        type: true,
        host: true,
        port: true,
        adminUsername: true,
        adminSecretEncrypted: true,
      },
    });
    if (!instance) {
      throw new AppException(ErrorCodes.SERVER_NOT_FOUND, 'Managed instance not found', 404);
    }
    if (instance.status !== 'ONLINE') {
      throw new AppException(ErrorCodes.CONFLICT, 'Managed instance is not online', 409);
    }
    if (quotaMb <= 0 || instance.usedMb + quotaMb > instance.capacityMb) {
      throw new AppException(ErrorCodes.NO_CAPACITY, 'Managed instance has no capacity', 409);
    }
    const reserved = await this.prisma.managedInstance.updateMany({
      where: {
        id: instanceId,
        status: 'ONLINE',
        usedMb: { lte: instance.capacityMb - quotaMb },
      },
      data: { usedMb: { increment: quotaMb } },
    });
    if (reserved.count !== 1) {
      throw new AppException(ErrorCodes.NO_CAPACITY, 'Managed instance has no capacity', 409);
    }
    return instance;
  }

  async listAllocations(workspaceId: string) {
    const items = await this.prisma.managedAllocation.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
      include: {
        instance: {
          select: { id: true, name: true, type: true, host: true, port: true, endpoint: true },
        },
      },
    });
    return {
      items: items.map((allocation) => ({
        ...allocation,
        secretEncrypted: undefined,
        priceIrr: allocation.priceIrr.toString(),
      })),
    };
  }

  async createAllocation(
    actor: { userId?: string; workspaceId: string },
    input: {
      instanceId: string;
      databaseName: string;
      quotaMb: number;
      priceIrr: number;
    },
  ) {
    const instance = await this.reserveCapacity(input.instanceId, input.quotaMb);
    const password = randomToken(24);
    const username = `u_${randomToken(6)
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()}`;
    let bucketName: string | null = null;
    let accessKey: string | null = null;
    let connectionHost =
      instance.type === 'OBJECT_STORAGE'
        ? (this.config.get<string>('S3_ENDPOINT') ?? null)
        : instance.host;
    let connectionPort = instance.type === 'OBJECT_STORAGE' ? 9000 : instance.port;

    try {
      if (instance.type === 'POSTGRESQL') {
        const client = await this.adminClient({
          ...instance,
          adminUsername: instance.adminUsername ?? 'postgres',
          adminSecretEncrypted: instance.adminSecretEncrypted,
        });
        try {
          await client.query(
            `CREATE ROLE ${this.quoteIdentifier(username)} LOGIN PASSWORD '${password.replaceAll("'", "''")}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`,
          );
          await client.query(
            `CREATE DATABASE ${this.quoteIdentifier(input.databaseName)} OWNER ${this.quoteIdentifier(username)}`,
          );
          await client.query(
            `REVOKE ALL ON DATABASE ${this.quoteIdentifier(input.databaseName)} FROM PUBLIC`,
          );
          await client.query(
            `GRANT CONNECT ON DATABASE ${this.quoteIdentifier(input.databaseName)} TO ${this.quoteIdentifier(username)}`,
          );
        } finally {
          await client.end();
        }
      } else if (instance.type === 'OBJECT_STORAGE') {
        bucketName = `abh-${randomToken(8)
          .replace(/[^a-z0-9]/gi, '')
          .toLowerCase()}`;
        accessKey = `AK${randomToken(10)
          .replace(/[^A-Z0-9]/g, '')
          .toUpperCase()}`.slice(0, 20);
        await this.minio.createBucket(bucketName);
        await this.minio.createUser(accessKey, password);
        const policyName = `policy-${bucketName}`;
        await this.minio.addBucketPolicy(policyName, bucketName);
        await this.minio.setUserPolicy(accessKey, policyName);
      } else {
        throw new AppException(
          ErrorCodes.BACKUP_UNSUPPORTED,
          `${instance.type} allocation provisioning is not available in this environment`,
          501,
        );
      }

      const allocation = await this.prisma.managedAllocation.create({
        data: {
          instanceId: instance.id,
          workspaceId: actor.workspaceId,
          databaseName: input.databaseName,
          username,
          secretEncrypted: this.encryption.encrypt(password),
          quotaMb: input.quotaMb,
          priceIrr: BigInt(Math.max(0, Math.round(input.priceIrr))),
          bucketName,
          accessKey,
          connectionHost,
          connectionPort,
          status: 'ACTIVE',
        },
        select: {
          id: true,
          instanceId: true,
          databaseName: true,
          username: true,
          bucketName: true,
          accessKey: true,
          connectionHost: true,
          connectionPort: true,
          quotaMb: true,
          priceIrr: true,
          status: true,
          createdAt: true,
        },
      });
      return {
        ...allocation,
        priceIrr: allocation.priceIrr.toString(),
        credentials: {
          host: connectionHost,
          port: connectionPort,
          database: bucketName ?? input.databaseName,
          username: accessKey ?? username,
          password,
        },
      };
    } catch (error) {
      await this.prisma.managedInstance.update({
        where: { id: instance.id },
        data: { usedMb: { decrement: input.quotaMb } },
      });
      if (bucketName) await this.minio.deleteBucket(bucketName).catch(() => undefined);
      if (accessKey) await this.minio.removeUser(accessKey).catch(() => undefined);
      throw error;
    }
  }

  async suspendAllocation(actor: Actor, allocationId: string) {
    const allocation = await this.prisma.managedAllocation.findFirst({
      where: { id: allocationId, ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}) },
      include: { instance: true },
    });
    if (!allocation) {
      throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    }
    if (allocation.status !== 'ACTIVE') return { ok: true, status: allocation.status };
    if (allocation.instance.type === 'POSTGRESQL') {
      const client = await this.adminClient(allocation.instance);
      try {
        await client.query(
          `ALTER DATABASE ${this.quoteIdentifier(allocation.databaseName)} ALLOW_CONNECTIONS false`,
        );
        await client.query(
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
          [allocation.databaseName],
        );
      } finally {
        await client.end();
      }
    } else if (allocation.instance.type === 'OBJECT_STORAGE' && allocation.accessKey) {
      await this.minio.setUserStatus(allocation.accessKey, false);
    }
    await this.prisma.managedAllocation.update({
      where: { id: allocation.id },
      data: { status: 'SUSPENDED', suspendedAt: new Date() },
    });
    return { ok: true, status: 'SUSPENDED' };
  }

  async resumeAllocation(actor: Actor, allocationId: string) {
    const allocation = await this.prisma.managedAllocation.findFirst({
      where: { id: allocationId, ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}) },
      include: { instance: true },
    });
    if (!allocation) {
      throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    }
    if (allocation.status !== 'SUSPENDED') return { ok: true, status: allocation.status };
    if (allocation.instance.type === 'POSTGRESQL') {
      const client = await this.adminClient(allocation.instance);
      try {
        await client.query(
          `ALTER DATABASE ${this.quoteIdentifier(allocation.databaseName)} ALLOW_CONNECTIONS true`,
        );
      } finally {
        await client.end();
      }
    } else if (allocation.instance.type === 'OBJECT_STORAGE' && allocation.accessKey) {
      await this.minio.setUserStatus(allocation.accessKey, true);
    }
    await this.prisma.managedAllocation.update({
      where: { id: allocation.id },
      data: { status: 'ACTIVE', suspendedAt: null },
    });
    return { ok: true, status: 'ACTIVE' };
  }

  async deleteAllocation(actor: Actor, allocationId: string) {
    const allocation = await this.prisma.managedAllocation.findFirst({
      where: { id: allocationId, ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}) },
      include: { instance: true },
    });
    if (!allocation) {
      throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    }
    if (allocation.status === 'DELETED') return { ok: true };
    if (allocation.instance.type === 'POSTGRESQL') {
      const client = await this.adminClient(allocation.instance);
      try {
        await client.query(
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
          [allocation.databaseName],
        );
        await client.query(
          `DROP DATABASE IF EXISTS ${this.quoteIdentifier(allocation.databaseName)}`,
        );
        await client.query(`DROP ROLE IF EXISTS ${this.quoteIdentifier(allocation.username)}`);
      } finally {
        await client.end();
      }
    } else if (allocation.instance.type === 'OBJECT_STORAGE') {
      if (allocation.accessKey)
        await this.minio.removeUser(allocation.accessKey).catch(() => undefined);
      if (allocation.bucketName)
        await this.minio.deleteBucket(allocation.bucketName).catch(() => undefined);
    }
    await this.prisma.$transaction([
      this.prisma.managedAllocation.update({
        where: { id: allocation.id },
        data: { status: 'DELETED', deletedAt: new Date() },
      }),
      this.prisma.managedInstance.update({
        where: { id: allocation.instanceId },
        data: { usedMb: { decrement: allocation.quotaMb } },
      }),
    ]);
    return { ok: true };
  }

  private connectionString(allocation: {
    databaseName: string;
    username: string;
    secretEncrypted: string;
    connectionHost: string | null;
    connectionPort: number | null;
    instance: { host: string; port: number };
  }): string {
    const password = this.encryption.decrypt(allocation.secretEncrypted);
    const host = allocation.connectionHost ?? allocation.instance.host;
    const port = allocation.connectionPort ?? allocation.instance.port;
    return `postgresql://${encodeURIComponent(allocation.username)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(allocation.databaseName)}`;
  }

  private async runBinary(command: string, args: string[], stdin?: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
      const chunks: Buffer[] = [];
      let size = 0;
      const errors: Buffer[] = [];
      child.stdout.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 256 * 1024 * 1024) {
          child.kill('SIGKILL');
          reject(new Error('backup exceeded the 256 MiB limit'));
          return;
        }
        chunks.push(chunk);
      });
      child.stderr.on('data', (chunk: Buffer) => errors.push(chunk));
      child.on('error', reject);
      child.on('close', (code) => {
        if (code !== 0) {
          reject(
            new Error(
              `${command} exited with ${code}: ${Buffer.concat(errors).toString().slice(0, 1000)}`,
            ),
          );
          return;
        }
        resolve(Buffer.concat(chunks));
      });
      if (stdin) child.stdin.end(stdin);
      else child.stdin.end();
    });
  }

  async createAllocationBackup(actor: Actor, allocationId: string) {
    const allocation = await this.prisma.managedAllocation.findFirst({
      where: {
        id: allocationId,
        ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}),
        status: { not: 'DELETED' },
      },
      include: { instance: true },
    });
    if (!allocation) throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    if (allocation.instance.type !== 'POSTGRESQL') {
      throw new AppException(
        ErrorCodes.BACKUP_UNSUPPORTED,
        'Allocation backups are implemented for PostgreSQL allocations',
        501,
      );
    }
    const backup = await this.prisma.allocationBackup.create({
      data: {
        allocationId,
        workspaceId: actor.workspaceId,
        status: 'RUNNING',
        startedAt: new Date(),
      },
    });
    try {
      const dump = await this.runBinary(this.config.get<string>('PG_DUMP_BIN') ?? 'pg_dump', [
        '--clean',
        '--if-exists',
        '--no-owner',
        '--no-privileges',
        this.connectionString(allocation),
      ]);
      const compressed = gzipSync(dump);
      const key = randomBytes(32);
      const encrypted = this.encryptBuffer(compressed, key);
      const storageKey = `managed/${allocationId}/${backup.id}.enc`;
      const checksum = createHash('sha256').update(encrypted).digest('hex');
      await this.storage.put(storageKey, encrypted, { sha256: checksum });
      const completed = await this.prisma.allocationBackup.update({
        where: { id: backup.id },
        data: {
          status: 'SUCCEEDED',
          sizeBytes: BigInt(encrypted.length),
          storageKey,
          checksum,
          keyEncrypted: this.encryption.encrypt(key.toString('base64')),
          completedAt: new Date(),
        },
      });
      return { ...completed, sizeBytes: completed.sizeBytes?.toString() ?? null };
    } catch (error) {
      await this.prisma.allocationBackup.update({
        where: { id: backup.id },
        data: {
          status: 'FAILED',
          errorMessage: (error instanceof Error ? error.message : 'Backup failed').slice(0, 1000),
          completedAt: new Date(),
        },
      });
      throw new AppException(
        ErrorCodes.BACKUP_UNSUPPORTED,
        `Allocation backup failed: ${error instanceof Error ? error.message : String(error)}`,
        502,
      );
    }
  }

  private encryptBuffer(data: Buffer, key: Buffer): Buffer {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
  }

  private decryptBuffer(payload: Buffer, key: Buffer): Buffer {
    const iv = payload.subarray(0, 12);
    const tag = payload.subarray(12, 28);
    const data = payload.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]);
  }

  async restoreAllocationBackup(actor: Actor, allocationId: string, backupId: string) {
    const [allocation, backup] = await Promise.all([
      this.prisma.managedAllocation.findFirst({
        where: {
          id: allocationId,
          ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}),
          status: { not: 'DELETED' },
        },
        include: { instance: true },
      }),
      this.prisma.allocationBackup.findFirst({
        where: {
          id: backupId,
          allocationId,
          ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}),
          status: 'SUCCEEDED',
        },
      }),
    ]);
    if (!allocation) throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    if (!backup?.storageKey || !backup.keyEncrypted) {
      throw new AppException(ErrorCodes.BACKUP_NOT_FOUND, 'Backup not found', 404);
    }
    const encrypted = await this.storage.get(backup.storageKey);
    if (
      backup.checksum &&
      createHash('sha256').update(encrypted).digest('hex') !== backup.checksum
    ) {
      throw new AppException(ErrorCodes.BACKUP_NOT_FOUND, 'Backup checksum mismatch', 409);
    }
    const key = Buffer.from(this.encryption.decrypt(backup.keyEncrypted), 'base64');
    const sql = gunzipSync(this.decryptBuffer(encrypted, key));
    await this.runBinary(
      this.config.get<string>('PSQL_BIN') ?? 'psql',
      ['-v', 'ON_ERROR_STOP=1', this.connectionString(allocation)],
      sql,
    );
    return { ok: true, restoredAt: new Date() };
  }

  async listAllocationBackups(actor: Actor, allocationId: string) {
    const allocation = await this.prisma.managedAllocation.findFirst({
      where: { id: allocationId, ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}) },
      select: { id: true, workspaceId: true, instanceId: true },
    });
    if (!allocation) throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    const items = await this.prisma.allocationBackup.findMany({
      where: { allocationId, workspaceId: actor.workspaceId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        status: true,
        sizeBytes: true,
        checksum: true,
        errorMessage: true,
        completedAt: true,
        createdAt: true,
      },
    });
    return {
      items: items.map((item) => ({
        ...item,
        sizeBytes: item.sizeBytes?.toString() ?? null,
      })),
    };
  }

  async migrateAllocationAsAdmin(
    userId: string,
    allocationId: string,
    input: { projectId: string; environmentId: string; backupId: string },
  ) {
    const allocation = await this.prisma.managedAllocation.findUnique({
      where: { id: allocationId },
      select: { workspaceId: true },
    });
    if (!allocation) throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    return this.migrateToDedicated(
      { userId, workspaceId: allocation.workspaceId },
      input.projectId,
      allocationId,
      input.environmentId,
      input.backupId,
    );
  }

  async migrateToDedicated(
    actor: Actor & { userId: string },
    projectId: string,
    allocationId: string,
    environmentId: string,
    backupId: string,
  ) {
    const allocation = await this.prisma.managedAllocation.findFirst({
      where: {
        id: allocationId,
        ...(actor.workspaceId ? { workspaceId: actor.workspaceId } : {}),
        status: 'ACTIVE',
      },
    });
    if (!allocation) throw new AppException(ErrorCodes.NOT_FOUND, 'Allocation not found', 404);
    const backup = await this.prisma.allocationBackup.findFirst({
      where: { id: backupId, allocationId, status: 'SUCCEEDED' },
    });
    if (!backup?.storageKey || !backup.keyEncrypted) {
      throw new AppException(ErrorCodes.BACKUP_NOT_FOUND, 'Backup not found', 404);
    }
    const password = randomToken(24);
    const service = await this.services.create(
      actor,
      projectId,
      environmentId,
      {
        name: `${allocation.databaseName} dedicated`,
        image: 'postgres:16.6-alpine',
        cpuMillicores: 500,
        memoryMb: 512,
        internalPort: 5432,
        runAsUser: '70:70',
      },
      {
        env: [
          { key: 'POSTGRES_DB', value: allocation.databaseName, secret: false },
          { key: 'POSTGRES_USER', value: allocation.username, secret: false },
          { key: 'POSTGRES_PASSWORD', value: password, secret: true },
        ],
        volume: {
          sizeMb: Math.max(allocation.quotaMb, 512),
          mountPath: '/var/lib/postgresql/data',
        },
      },
    );
    const restore = await this.prisma.$transaction(async (tx) => {
      const managedBackup = await tx.backup.create({
        data: {
          workspaceId: actor.workspaceId,
          serviceId: service.id,
          status: 'SUCCEEDED',
          strategy: 'NATIVE_LOGICAL',
          sizeBytes: backup.sizeBytes,
          storageKey: backup.storageKey,
          checksum: backup.checksum,
          encryptionKeyEncrypted: backup.keyEncrypted,
          completedAt: new Date(),
          requestedByUserId: actor.userId,
        },
      });
      const pending = await tx.backupRestore.create({
        data: {
          backupId: managedBackup.id,
          workspaceId: actor.workspaceId,
          targetServiceId: service.id,
          status: 'PENDING',
        },
      });
      await tx.managedAllocation.update({
        where: { id: allocationId },
        data: { migratedToServiceId: service.id, status: 'SUSPENDED', suspendedAt: new Date() },
      });
      return pending;
    });
    return { service, restore };
  }
}
