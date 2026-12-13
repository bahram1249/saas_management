-- AlterTable
ALTER TABLE "Backup" ADD COLUMN     "encryptionKeyEncrypted" TEXT,
ADD COLUMN     "errorMessage" TEXT,
ADD COLUMN     "policyId" TEXT,
ADD COLUMN     "requestedByUserId" TEXT;

-- CreateTable
CREATE TABLE "BackupPolicy" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "intervalHours" INTEGER NOT NULL DEFAULT 24,
    "retentionDays" INTEGER NOT NULL DEFAULT 14,
    "maxBackups" INTEGER NOT NULL DEFAULT 10,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BackupPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackupRestore" (
    "id" TEXT NOT NULL,
    "backupId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "targetServiceId" TEXT NOT NULL,
    "status" "BackupStatus" NOT NULL DEFAULT 'PENDING',
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BackupRestore_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BackupPolicy_serviceId_key" ON "BackupPolicy"("serviceId");

-- CreateIndex
CREATE INDEX "BackupPolicy_workspaceId_idx" ON "BackupPolicy"("workspaceId");

-- CreateIndex
CREATE INDEX "BackupPolicy_nextRunAt_idx" ON "BackupPolicy"("nextRunAt");

-- CreateIndex
CREATE INDEX "BackupRestore_backupId_idx" ON "BackupRestore"("backupId");

-- CreateIndex
CREATE INDEX "BackupRestore_workspaceId_createdAt_idx" ON "BackupRestore"("workspaceId", "createdAt");

-- AddForeignKey
ALTER TABLE "Backup" ADD CONSTRAINT "Backup_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "BackupPolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackupPolicy" ADD CONSTRAINT "BackupPolicy_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackupPolicy" ADD CONSTRAINT "BackupPolicy_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BackupRestore" ADD CONSTRAINT "BackupRestore_backupId_fkey" FOREIGN KEY ("backupId") REFERENCES "Backup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
