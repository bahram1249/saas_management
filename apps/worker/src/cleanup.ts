import type { PrismaClient } from '@prisma/client';

const DAY_MS = 24 * 60 * 60 * 1000;
const OPERATION_TIMEOUT_MS = 60 * 60 * 1000;

export interface CleanupResult {
  sessions: number;
  resetTokens: number;
  invitations: number;
  staleOperations: number;
  agentNonces: number;
}

/**
 * Removes data that is past its retention window and fails operations that
 * exceeded their execution deadline. Financial records, audit events, backups
 * and volumes are never touched here.
 */
export async function runCleanup(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<CleanupResult> {
  const sessionCutoff = new Date(now.getTime() - 30 * DAY_MS);
  const resetCutoff = new Date(now.getTime() - 30 * DAY_MS);
  const invitationCutoff = new Date(now.getTime() - 30 * DAY_MS);
  const operationCutoff = new Date(now.getTime() - OPERATION_TIMEOUT_MS);

  const [sessions, resetTokens, invitations, staleOperations, agentNonces] =
    await prisma.$transaction([
      prisma.session.deleteMany({
        where: {
          OR: [{ expiresAt: { lt: sessionCutoff } }, { revokedAt: { lt: sessionCutoff } }],
        },
      }),
      prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: resetCutoff } } }),
      prisma.invitation.deleteMany({
        where: { expiresAt: { lt: invitationCutoff }, acceptedAt: null },
      }),
      prisma.operation.updateMany({
        where: {
          status: 'RUNNING',
          OR: [{ startedAt: { lt: operationCutoff } }, { startedAt: null }],
        },
        data: {
          status: 'FAILED',
          progress: 0,
          errorCode: 'OPERATION_TIMEOUT',
          errorMessage: 'The agent did not report a result before the operation deadline.',
          finishedAt: now,
        },
      }),
      prisma.agentNonce.deleteMany({ where: { expiresAt: { lt: now } } }),
    ]);

  return {
    sessions: sessions.count,
    resetTokens: resetTokens.count,
    invitations: invitations.count,
    staleOperations: staleOperations.count,
    agentNonces: agentNonces.count,
  };
}
