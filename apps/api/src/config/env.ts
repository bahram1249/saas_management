import { z } from 'zod';

const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_NAME: z.string().default('AbarHost'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  ADMIN_URL: z.string().url().default('http://localhost:3001'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  TEST_DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  APP_ENCRYPTION_KEY: z.string().min(16, 'APP_ENCRYPTION_KEY is required'),
  SESSION_COOKIE_NAME: z.string().default('abarhost_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: booleanFromEnv,
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:3001'),
  DEV_EXPOSE_RESET_TOKEN: booleanFromEnv,
  SEED_DEMO_DATA: booleanFromEnv,
  ENABLE_API_DOCS: booleanFromEnv,
  PLATFORM_ALLOW_UNTRUSTED_WORKLOADS: booleanFromEnv,
  PLATFORM_BASE_DOMAINS: z.string().default('apps.abarhost.local'),
  MAIL_TRANSPORT: z.enum(['log', 'smtp']).default('log'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_SECURE: booleanFromEnv,
  MAIL_FROM: z.string().default('AbarHost <no-reply@abarhost.local>'),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  DNS_RESOLVER: z.string().optional(),
  DOMAIN_VERIFICATION_PREFIX: z.string().default('_abarhost'),
  DOMAIN_VERIFICATION_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(5000),
  METRICS_ENABLED: booleanFromEnv,
  METRICS_TOKEN: z.string().optional(),
  PAYMENT_SIMULATOR_ENABLED: booleanFromEnv,
  PAYMENT_SIMULATOR_SECRET: z.string().min(16).optional(),
  DEV_EXPOSE_VERIFICATION_TOKEN: booleanFromEnv,
  ACME_ENABLED: booleanFromEnv,
  ACME_DIRECTORY_URL: z
    .string()
    .url()
    .default('https://acme-staging-v02.api.letsencrypt.org/directory'),
  ACME_EMAIL: z.string().default('admin@abarhost.local'),
  ACME_CHALLENGE_TYPE: z.enum(['http', 'dns']).default('http'),
  ACME_DNS_PROVIDER: z.enum(['manual', 'powerdns']).default('manual'),
  ACME_ALLOW_MANUAL_DNS: booleanFromEnv,
  ACME_INSECURE: booleanFromEnv,
  ACME_SKIP_CHALLENGE_VERIFICATION: booleanFromEnv,
  ACME_CHALLENGE_TARGET: z.string().optional(),
  POWERDNS_API_URL: z.string().optional(),
  POWERDNS_API_KEY: z.string().optional(),
  POWERDNS_ZONE: z.string().optional(),
  INTERNAL_JOBS_TOKEN: z.string().optional(),
  LOKI_URL: z.string().url().optional(),
  PROMETHEUS_URL: z.string().url().optional(),
  SMS_WEBHOOK_URL: z.string().url().optional(),
  SMS_WEBHOOK_TOKEN: z.string().optional(),
  S3_ENDPOINT: z.string().url().default('http://localhost:9000'),
  S3_PUBLIC_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('abarhost-backups'),
  S3_ACCESS_KEY: z.string().default('abarhost'),
  S3_SECRET_KEY: z.string().default('abarhost_dev_minio_only'),
  BACKUP_COST_IRR_PER_GB_MONTH: z.coerce.number().int().min(0).default(0),
});

export type Env = z.infer<typeof EnvSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}

export function parseOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}
