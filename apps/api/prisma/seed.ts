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
