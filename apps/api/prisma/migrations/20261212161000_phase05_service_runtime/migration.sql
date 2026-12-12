-- Container runtime identity and lifecycle bookkeeping for phase 05.
ALTER TABLE "Service" ADD COLUMN "containerId" TEXT;
ALTER TABLE "Service" ADD COLUMN "containerName" TEXT;
ALTER TABLE "Service" ADD COLUMN "lastError" TEXT;
ALTER TABLE "Service" ADD COLUMN "lastStartedAt" TIMESTAMP(3);
ALTER TABLE "Service" ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Service_containerName_key" ON "Service"("containerName");
