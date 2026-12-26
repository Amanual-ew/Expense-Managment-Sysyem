-- Add structured request details while preserving existing resource requests.
CREATE TYPE "RequestPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

ALTER TABLE "ResourceRequest"
  ADD COLUMN "itemName" TEXT NOT NULL DEFAULT 'General resource',
  ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "priority" "RequestPriority" NOT NULL DEFAULT 'NORMAL',
  ADD COLUMN "neededBy" DATE,
  ADD COLUMN "specifications" TEXT;

UPDATE "ResourceRequest" AS request
SET "itemName" = category."name"
FROM "Category" AS category
WHERE request."categoryId" = category."id";

ALTER TABLE "ResourceRequest" ALTER COLUMN "itemName" DROP DEFAULT;
