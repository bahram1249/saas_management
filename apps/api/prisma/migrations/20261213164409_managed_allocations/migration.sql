-- AlterTable
ALTER TABLE "ManagedAllocation" ADD COLUMN     "accessKey" TEXT,
ADD COLUMN     "bucketName" TEXT,
ADD COLUMN     "connectionHost" TEXT,
ADD COLUMN     "connectionPort" INTEGER,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "suspendedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ManagedInstance" ADD COLUMN     "adminUsername" TEXT,
ADD COLUMN     "endpoint" TEXT,
ADD COLUMN     "statusMessage" TEXT;

-- CreateTable
CREATE TABLE "AllocationBackup" (
    "id" TEXT NOT NULL,
    "allocationId" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "status" "BackupStatus" NOT NULL DEFAULT 'PENDING',
    "sizeBytes" BIGINT,
    "storageKey" TEXT,
    "checksum" TEXT,
    "keyEncrypted" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AllocationBackup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AllocationBackup_allocationId_createdAt_idx" ON "AllocationBackup"("allocationId", "createdAt");

-- CreateIndex
CREATE INDEX "AllocationBackup_workspaceId_idx" ON "AllocationBackup"("workspaceId");

-- AddForeignKey
ALTER TABLE "AllocationBackup" ADD CONSTRAINT "AllocationBackup_allocationId_fkey" FOREIGN KEY ("allocationId") REFERENCES "ManagedAllocation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
