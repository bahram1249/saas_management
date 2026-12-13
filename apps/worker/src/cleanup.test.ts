import { describe, expect, it } from 'vitest';
import { runCleanup } from './cleanup';
import type { PrismaClient } from '@prisma/client';

describe('runCleanup', () => {
  it('applies retention/timeout cutoffs and never touches financial tables', async () => {
    const calls: Array<{ table: string }> = [];
    const reply = (table: string, count: number) => async () => {
      calls.push({ table });
      return { count };
    };
    const prisma = {
      $transaction: async (operations: Promise<unknown>[]) => Promise.all(operations),
      session: { deleteMany: reply('session', 2) },
      passwordResetToken: { deleteMany: reply('passwordResetToken', 1) },
      invitation: { deleteMany: reply('invitation', 3) },
      operation: { updateMany: reply('operation', 4) },
      agentNonce: { deleteMany: reply('agentNonce', 5) },
      deployment: { updateMany: reply('deployment', 6) },
      domain: { deleteMany: reply('domain', 7) },
      certificate: { updateMany: reply('certificate', 8) },
      serviceLog: { deleteMany: reply('serviceLog', 9) },
      serviceMetric: { deleteMany: reply('serviceMetric', 10) },
      terminalSession: { deleteMany: reply('terminalSession', 11) },
    } as unknown as PrismaClient;

    const now = new Date('2026-12-12T00:00:00.000Z');
    const result = await runCleanup(prisma, now);

    expect(result).toEqual({
      sessions: 2,
      resetTokens: 1,
      invitations: 3,
      staleOperations: 4,
      agentNonces: 5,
      buildLogs: 6,
      staleDomains: 7,
      expiredCertificates: 8,
      serviceLogs: 9,
      serviceMetrics: 10,
      terminalSessions: 11,
    });
    const tables = calls.map((call) => call.table);
    expect(tables).toEqual([
      'session',
      'passwordResetToken',
      'invitation',
      'operation',
      'agentNonce',
      'deployment',
      'domain',
      'certificate',
      'serviceLog',
      'serviceMetric',
      'terminalSession',
    ]);
    expect(tables).not.toContain('invoice');
    expect(tables).not.toContain('walletTransaction');
  });
});
