import { loadEnvFile } from 'node:process';
import { resolve } from 'node:path';

loadEnvFile(resolve(__dirname, '../../../.env'));

process.env.NODE_ENV = 'test';
if (!process.env.TEST_DATABASE_URL) {
  throw new Error('TEST_DATABASE_URL is required for integration tests');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DEV_EXPOSE_RESET_TOKEN = 'true';
process.env.DEV_EXPOSE_VERIFICATION_TOKEN = 'true';
process.env.ENABLE_API_DOCS = 'false';
process.env.PLATFORM_ALLOW_UNTRUSTED_WORKLOADS = 'false';
process.env.MAIL_TRANSPORT = 'log';
process.env.DNS_RESOLVER = '127.0.0.1:9';
process.env.DOMAIN_VERIFICATION_TIMEOUT_MS = '1500';
process.env.METRICS_ENABLED = 'true';
process.env.PAYMENT_SIMULATOR_ENABLED = 'true';
process.env.PAYMENT_SIMULATOR_SECRET = 'test-payment-simulator-secret';
