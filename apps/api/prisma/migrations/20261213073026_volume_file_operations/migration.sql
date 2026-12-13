-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OperationType" ADD VALUE 'LIST_VOLUME_FILES';
ALTER TYPE "OperationType" ADD VALUE 'READ_VOLUME_FILE';
ALTER TYPE "OperationType" ADD VALUE 'WRITE_VOLUME_FILE';
ALTER TYPE "OperationType" ADD VALUE 'DELETE_VOLUME_FILE';
