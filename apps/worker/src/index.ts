import { PrismaClient } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { runCleanup } from './cleanup';

const QUEUE_NAME = 'maintenance';
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

async function callInternal(path: string): Promise<Record<string, unknown>> {
  const token = process.env.INTERNAL_JOBS_TOKEN;
  if (!token) return { skipped: true, reason: 'INTERNAL_JOBS_TOKEN is not configured' };
  const base = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
  const response = await fetch(`${base.replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: { 'x-internal-token': token },
  });
  if (!response.ok) {
    throw new Error(`${path} failed with HTTP ${response.status}`);
  }
  return (await response.json()) as Record<string, unknown>;
}

async function runAlertEvaluation(): Promise<Record<string, unknown>> {
  return callInternal('/api/internal/alerts/evaluate');
}

async function runBillingRenewals(): Promise<Record<string, unknown>> {
  return callInternal('/api/internal/billing/renewals');
}

async function runBackupPolicies(): Promise<Record<string, unknown>> {
  const due = await callInternal('/api/internal/backups/run-due');
  const restores = await callInternal('/api/internal/backups/process-restores');
  return { due, restores };
}

async function runCertificateRenewal(): Promise<Record<string, unknown>> {
  const token = process.env.INTERNAL_JOBS_TOKEN;
  if (!token) return { skipped: true, reason: 'INTERNAL_JOBS_TOKEN is not configured' };
  const base = process.env.INTERNAL_API_URL ?? 'http://localhost:4000';
  const response = await fetch(`${base.replace(/\/$/, '')}/api/internal/certificates/renew`, {
    method: 'POST',
    headers: { 'x-internal-token': token },
  });
  if (!response.ok) {
    throw new Error(`certificate renewal failed with HTTP ${response.status}`);
  }
  return (await response.json()) as Record<string, unknown>;
}

function log(level: 'info' | 'error', message: string, extra: Record<string, unknown> = {}): void {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    service: 'abarhost-worker',
    message,
    ...extra,
  });
  if (level === 'error') process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
}

async function main(): Promise<void> {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:56379';
  const prisma = new PrismaClient();
  const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue(QUEUE_NAME, { connection });

  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      if (job.name === 'cleanup') {
        const result = await runCleanup(prisma);
        log('info', 'cleanup completed', { jobId: job.id, ...result });
        return result;
      }
      if (job.name === 'certificate-renewal') {
        const result = await runCertificateRenewal();
        log('info', 'certificate renewal completed', { jobId: job.id, ...result });
        return result;
      }
      if (job.name === 'evaluate-alerts') {
        const result = await runAlertEvaluation();
        log('info', 'alert evaluation completed', { jobId: job.id, ...result });
        return result;
      }
      if (job.name === 'backup-policies') {
        const result = await runBackupPolicies();
        log('info', 'backup policies processed', { jobId: job.id, ...result });
        return result;
      }
      if (job.name === 'billing-renewals') {
        const result = await runBillingRenewals();
        log('info', 'billing renewals processed', { jobId: job.id, ...result });
        return result;
      }
      throw new Error(`Unknown maintenance job: ${job.name}`);
    },
    { connection, concurrency: 1 },
  );

  worker.on('failed', (job, error) => {
    log('error', 'job failed', { jobId: job?.id, error: error.message });
  });

  async function enqueueCleanup(): Promise<void> {
    const bucket = Math.floor(Date.now() / SIX_HOURS_MS);
    await queue.add(
      'cleanup',
      {},
      {
        jobId: `cleanup-${bucket}`,
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    );
  }

  async function enqueueRenewal(): Promise<void> {
    const bucket = Math.floor(Date.now() / SIX_HOURS_MS);
    await queue.add(
      'certificate-renewal',
      {},
      { jobId: `certificate-renewal-${bucket}`, removeOnComplete: 20, removeOnFail: 20 },
    );
  }

  const FIVE_MINUTES_MS = 5 * 60 * 1000;
  async function enqueueAlerts(): Promise<void> {
    const bucket = Math.floor(Date.now() / FIVE_MINUTES_MS);
    await queue.add(
      'evaluate-alerts',
      {},
      { jobId: `evaluate-alerts-${bucket}`, removeOnComplete: 100, removeOnFail: 100 },
    );
  }

  const ONE_HOUR_MS = 60 * 60 * 1000;
  async function enqueueBackups(): Promise<void> {
    const bucket = Math.floor(Date.now() / ONE_HOUR_MS);
    await queue.add(
      'backup-policies',
      {},
      { jobId: `backup-policies-${bucket}`, removeOnComplete: 50, removeOnFail: 50 },
    );
  }

  await enqueueCleanup();
  await enqueueRenewal();
  await enqueueAlerts();
  await enqueueBackups();
  async function enqueueBilling(): Promise<void> {
    const bucket = Math.floor(Date.now() / SIX_HOURS_MS);
    await queue.add(
      'billing-renewals',
      {},
      { jobId: `billing-renewals-${bucket}`, removeOnComplete: 20, removeOnFail: 20 },
    );
  }
  await enqueueBilling();
  const timer = setInterval(() => {
    void enqueueCleanup().catch((error: unknown) =>
      log('error', 'failed to enqueue cleanup', {
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    void enqueueRenewal().catch((error: unknown) =>
      log('error', 'failed to enqueue certificate renewal', {
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    void enqueueBilling().catch((error: unknown) =>
      log('error', 'failed to enqueue billing renewals', {
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }, SIX_HOURS_MS);

  const alertTimer = setInterval(() => {
    void enqueueAlerts().catch((error: unknown) =>
      log('error', 'failed to enqueue alert evaluation', {
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }, FIVE_MINUTES_MS);

  const backupTimer = setInterval(() => {
    void enqueueBackups().catch((error: unknown) =>
      log('error', 'failed to enqueue backup policies', {
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }, ONE_HOUR_MS);

  log('info', 'worker started', {
    queue: QUEUE_NAME,
    redis: redisUrl.replace(/\/\/.*@/, '//***@'),
  });

  const shutdown = async (signal: string): Promise<void> => {
    log('info', 'worker shutting down', { signal });
    clearInterval(timer);
    clearInterval(alertTimer);
    clearInterval(backupTimer);
    await worker.close();
    await queue.close();
    await connection.quit();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  log('error', 'worker crashed', {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
  process.exit(1);
});
