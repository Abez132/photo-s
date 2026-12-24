-- Custom tags chosen by album owners.

-- AlterTable
ALTER TABLE "Album" ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
