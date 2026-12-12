import { PrismaClient } from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { runCleanup } from './cleanup';

const QUEUE_NAME = 'maintenance';
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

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
      if (job.name !== 'cleanup') {
        throw new Error(`Unknown maintenance job: ${job.name}`);
      }
      const result = await runCleanup(prisma);
      log('info', 'cleanup completed', { jobId: job.id, ...result });
      return result;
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

  await enqueueCleanup();
  const timer = setInterval(() => {
    void enqueueCleanup().catch((error: unknown) =>
      log('error', 'failed to enqueue cleanup', {
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }, SIX_HOURS_MS);

  log('info', 'worker started', {
    queue: QUEUE_NAME,
    redis: redisUrl.replace(/\/\/.*@/, '//***@'),
  });

  const shutdown = async (signal: string): Promise<void> => {
    log('info', 'worker shutting down', { signal });
    clearInterval(timer);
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
