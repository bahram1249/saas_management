-- AlterEnum
ALTER TYPE "OperationType" ADD VALUE 'AGENT_PROBE';

-- CreateTable
CREATE TABLE "AgentNonce" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentNonce_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AgentNonce_expiresAt_idx" ON "AgentNonce"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgentNonce_agentId_nonce_key" ON "AgentNonce"("agentId", "nonce");

-- AddForeignKey
ALTER TABLE "AgentNonce" ADD CONSTRAINT "AgentNonce_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "ServerAgent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
