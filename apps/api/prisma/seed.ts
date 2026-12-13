import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/common/security';

const prisma = new PrismaClient();

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'AbarHost!2345';

async function upsertUser(email: string, name: string, isPlatformAdmin = false) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  return prisma.user.upsert({
    where: { email },
    update: { name, passwordHash, isPlatformAdmin },
    create: { email, name, passwordHash, isPlatformAdmin },
  });
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo data in production');
  }

  const plans = [
    {
      key: 'free',
      name: 'رایگان',
      description: 'برای آزمایش و پروژه‌های کوچک',
      monthlyPriceIrr: 0n,
      annualPriceIrr: 0n,
      cpuMillicores: 500,
      memoryMb: 512,
      storageMb: 1024,
      backupMb: 0,
      projectsLimit: 1,
      servicesLimit: 2,
      domainsLimit: 1,
      membersLimit: 1,
      deploymentRetention: 3,
      logRetentionDays: 3,
    },
    {
      key: 'starter',
      name: 'شروع',
      description: 'برای تیم‌های کوچک و محصولات در حال رشد',
      monthlyPriceIrr: 4_900_000n,
      annualPriceIrr: 49_000_000n,
      cpuMillicores: 2000,
      memoryMb: 4096,
      storageMb: 20 * 1024,
      backupMb: 10 * 1024,
      projectsLimit: 3,
      servicesLimit: 10,
      domainsLimit: 10,
      membersLimit: 5,
      deploymentRetention: 10,
      logRetentionDays: 14,
    },
    {
      key: 'pro',
      name: 'حرفه‌ای',
      description: 'برای تیم‌های محصول و بارهای تولیدی',
      monthlyPriceIrr: 14_900_000n,
      annualPriceIrr: 149_000_000n,
      cpuMillicores: 8000,
      memoryMb: 16384,
      storageMb: 100 * 1024,
      backupMb: 50 * 1024,
      projectsLimit: 20,
      servicesLimit: 50,
      domainsLimit: 100,
      membersLimit: 25,
      deploymentRetention: 30,
      logRetentionDays: 30,
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({ where: { key: plan.key }, update: plan, create: plan });
  }

  const templates = [
    {
      key: 'redis',
      name: 'Redis',
      category: 'CACHE' as const,
      description: 'کش درون‌حافظه‌ای پرسرعت برای session، صف و کش.',
      versions: [
        { version: '7.4', image: 'redis:7.4-alpine', port: 6379 },
        { version: '7.2', image: 'redis:7.2-alpine', port: 6379 },
      ],
      defaultPort: 6379,
      defaultCpuMillicores: 250,
      defaultMemoryMb: 256,
      defaultStorageMb: 0,
      configSchema: { runAsUser: 'redis' },
      enabled: true,
    },
    {
      key: 'nginx',
      name: 'Nginx (unprivileged)',
      category: 'WEB_SERVER' as const,
      description: 'وب‌سرور سبک برای فایل‌های استاتیک و reverse proxy.',
      versions: [{ version: 'alpine', image: 'nginxinc/nginx-unprivileged:alpine', port: 8080 }],
      defaultPort: 8080,
      defaultCpuMillicores: 250,
      defaultMemoryMb: 128,
      configSchema: {},
      enabled: true,
    },
    {
      key: 'postgresql',
      name: 'PostgreSQL',
      category: 'DATABASE' as const,
      description: 'دیتابیس رابطه‌ای پایدار با والیوم و پشتیبان‌گیری.',
      versions: [
        { version: '16', image: 'postgres:16.6-alpine', port: 5432 },
        { version: '15', image: 'postgres:15.10-alpine', port: 5432 },
      ],
      defaultPort: 5432,
      defaultCpuMillicores: 500,
      defaultMemoryMb: 512,
      defaultStorageMb: 5120,
      configSchema: {
        volume: { mountPath: '/var/lib/postgresql/data', sizeMb: 5120, required: true },
        secret: ['POSTGRES_PASSWORD'],
        env: { POSTGRES_USER: 'abarhost', POSTGRES_DB: 'app' },
        runAsUser: '70:70',
      },
      enabled: true,
    },
    {
      key: 'minio',
      name: 'MinIO',
      category: 'STORAGE' as const,
      description: 'ذخیره‌سازی سازگار با S3 برای فایل‌ها و بکاپ.',
      versions: [{ version: 'latest', image: 'minio/minio:latest', port: 9000 }],
      defaultPort: 9000,
      defaultCpuMillicores: 250,
      defaultMemoryMb: 512,
      defaultStorageMb: 10240,
      configSchema: {
        command: 'server /data',
        volume: { mountPath: '/data', sizeMb: 10240, required: true },
        secret: ['MINIO_ROOT_USER', 'MINIO_ROOT_PASSWORD'],
      },
      enabled: true,
    },
    {
      key: 'sqlserver',
      name: 'SQL Server',
      category: 'DATABASE' as const,
      description: 'Microsoft SQL Server؛ نیازمند لایسنس معتبر برای محیط تولید.',
      versions: [
        { version: '2022', image: 'mcr.microsoft.com/mssql/server:2022-latest', port: 1433 },
      ],
      defaultPort: 1433,
      defaultCpuMillicores: 1000,
      defaultMemoryMb: 2048,
      defaultStorageMb: 10240,
      configSchema: {
        requiresDeployment: true,
        volume: { mountPath: '/var/opt/mssql', sizeMb: 10240, required: true },
        licensing: 'SQL Server production license required',
      },
      enabled: false,
    },
    {
      key: 'nodejs',
      name: 'Node.js',
      category: 'APPLICATION' as const,
      description: 'استقرار برنامه Node.js از طریق CLI یا Git (فاز استقرار).',
      versions: [
        { version: '22', image: 'node:22-alpine', port: 3000 },
        { version: '20', image: 'node:20-alpine', port: 3000 },
      ],
      defaultPort: 3000,
      defaultCpuMillicores: 500,
      defaultMemoryMb: 512,
      configSchema: { requiresDeployment: true },
      enabled: true,
    },
    {
      key: 'nestjs',
      name: 'NestJS',
      category: 'APPLICATION' as const,
      description: 'بک‌اند NestJS با build و runtime جدا (فاز استقرار).',
      versions: [{ version: '22', image: 'node:22-alpine', port: 3000 }],
      defaultPort: 3000,
      defaultCpuMillicores: 500,
      defaultMemoryMb: 512,
      configSchema: { requiresDeployment: true },
      enabled: false,
    },
    {
      key: 'nextjs',
      name: 'Next.js',
      category: 'APPLICATION' as const,
      description: 'اپلیکیشن Next.js با پشتیبانی SSR و استاتیک (فاز استقرار).',
      versions: [{ version: '22', image: 'node:22-alpine', port: 3000 }],
      defaultPort: 3000,
      defaultCpuMillicores: 1000,
      defaultMemoryMb: 1024,
      configSchema: { requiresDeployment: true },
      enabled: false,
    },
  ];

  for (const template of templates) {
    await prisma.serviceTemplate.upsert({
      where: { key: template.key },
      update: { configSchema: template.configSchema },
      create: template,
    });
  }

  if (process.env.SEED_DEMO_DATA !== 'true') {
    console.log('Plans seeded. Demo data skipped (SEED_DEMO_DATA is not true).');
    return;
  }

  const owner = await upsertUser('owner@abarhost.local', 'سارا محمدی');
  const developer = await upsertUser('dev@abarhost.local', 'امیر رضایی');
  const platformAdmin = await upsertUser('admin@abarhost.local', 'مدیر ابرهاست', true);

  let workspace = await prisma.workspace.findUnique({ where: { slug: 'demo' } });
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: {
        name: 'تیم دمو',
        slug: 'demo',
        createdByUserId: owner.id,
        memberships: {
          create: [
            { userId: owner.id, role: 'OWNER' },
            { userId: developer.id, role: 'DEVELOPER' },
          ],
        },
        wallet: { create: { balanceIrr: 0n } },
      },
    });
  }

  const project = await prisma.project.findUnique({
    where: { workspaceId_slug: { workspaceId: workspace.id, slug: 'online-shop' } },
  });
  if (!project) {
    await prisma.project.create({
      data: {
        workspaceId: workspace.id,
        name: 'فروشگاه آنلاین',
        slug: 'online-shop',
        description: 'پروژه نمونه برای ارزیابی پرتال مشتری',
        environments: {
          create: [
            { name: 'Production', slug: 'production', kind: 'PRODUCTION' },
            { name: 'Staging', slug: 'staging', kind: 'STAGING' },
          ],
        },
      },
    });
  }

  console.log('Demo data ready:');
  console.log(`  owner:    owner@abarhost.local / ${DEMO_PASSWORD}`);
  console.log(`  developer: dev@abarhost.local / ${DEMO_PASSWORD}`);
  console.log(`  admin:    admin@abarhost.local / ${DEMO_PASSWORD} (platform admin)`);
  console.log(`  workspace: ${workspace.name} (${workspace.slug})`);
  console.log(`  admin user id: ${platformAdmin.id}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
