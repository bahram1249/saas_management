import type { PrismaClient } from '@prisma/client';

const DAY_MS = 24 * 60 * 60 * 1000;
const OPERATION_TIMEOUT_MS = 60 * 60 * 1000;

export interface CleanupResult {
  sessions: number;
  resetTokens: number;
  invitations: number;
  staleOperations: number;
  agentNonces: number;
  buildLogs: number;
  staleDomains: number;
  expiredCertificates: number;
  serviceLogs: number;
  serviceMetrics: number;
  terminalSessions: number;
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
  const retentionDays = Number(process.env.BUILD_LOG_RETENTION_DAYS ?? 30);
  const buildLogCutoff = new Date(
    now.getTime() -
      (Number.isFinite(retentionDays) && retentionDays > 0 ? retentionDays : 30) * DAY_MS,
  );

  const domainCutoff = new Date(now.getTime() - 7 * DAY_MS);
  const logCutoff = new Date(now.getTime() - 7 * DAY_MS);
  const [
    sessions,
    resetTokens,
    invitations,
    staleOperations,
    agentNonces,
    buildLogs,
    staleDomains,
    expiredCertificates,
    serviceLogs,
    serviceMetrics,
    terminalSessions,
  ] = await prisma.$transaction([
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
    prisma.deployment.updateMany({
      where: { createdAt: { lt: buildLogCutoff }, buildLog: { not: null } },
      data: { buildLog: null },
    }),
    prisma.domain.deleteMany({
      where: {
        status: 'PENDING_VERIFICATION',
        isPlatformSubdomain: false,
        createdAt: { lt: domainCutoff },
      },
    }),
    prisma.certificate.updateMany({
      where: { status: 'ISSUED', expiresAt: { lt: now } },
      data: { status: 'EXPIRED' },
    }),
    prisma.serviceLog.deleteMany({ where: { createdAt: { lt: logCutoff } } }),
    prisma.serviceMetric.deleteMany({ where: { sampledAt: { lt: logCutoff } } }),
    prisma.terminalSession.deleteMany({ where: { expiresAt: { lt: logCutoff } } }),
  ]);

  return {
    sessions: sessions.count,
    resetTokens: resetTokens.count,
    invitations: invitations.count,
    staleOperations: staleOperations.count,
    agentNonces: agentNonces.count,
    buildLogs: buildLogs.count,
    staleDomains: staleDomains.count,
    expiredCertificates: expiredCertificates.count,
    serviceLogs: serviceLogs.count,
    serviceMetrics: serviceMetrics.count,
    terminalSessions: terminalSessions.count,
  };
}
