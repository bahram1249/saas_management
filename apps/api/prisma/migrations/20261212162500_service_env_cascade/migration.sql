-- Allow explicit environment/project deletion to clean up soft-deleted service
-- rows. Active services are blocked at the API layer before deletion, so this
-- cascade only removes metadata for already-deleted services.
ALTER TABLE "Service" DROP CONSTRAINT "Service_environmentId_fkey";
ALTER TABLE "Service" ADD CONSTRAINT "Service_environmentId_fkey" FOREIGN KEY ("environmentId") REFERENCES "Environment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
