-- The Custom album purpose stores its owner-entered label separately.
-- Replace the earlier free-form album tag list with this purpose label.

-- AlterEnum
ALTER TYPE "AlbumPurpose" ADD VALUE 'CUSTOM';

-- AlterTable
ALTER TABLE "Album" ADD COLUMN "customPurpose" TEXT;
ALTER TABLE "Album" DROP COLUMN "tags";
