ALTER TABLE "InfrastructureServer" ADD COLUMN "reservedDiskMb" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "InfrastructureServer" ADD COLUMN "volumeQuotaBackend" TEXT;
ALTER TABLE "Service" ADD COLUMN "configVersion" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Service" ADD COLUMN "appliedConfigVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Volume" ADD COLUMN "quotaBackend" TEXT;
CREATE UNIQUE INDEX "Volume_workspaceId_name_key" ON "Volume"("workspaceId", "name");
