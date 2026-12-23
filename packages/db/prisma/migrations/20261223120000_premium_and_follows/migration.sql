-- Premium subscription plans and album follows.

-- CreateEnum
CREATE TYPE "Tier" AS ENUM ('FREE', 'PREMIUM');

-- AlterTable
ALTER TABLE "User"
    ADD COLUMN "tier" "Tier" NOT NULL DEFAULT 'FREE',
    ADD COLUMN "premiumSince" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "User_tier_idx" ON "User"("tier");

-- CreateTable
CREATE TABLE "AlbumFollow" (
    "id" TEXT NOT NULL,
    "albumId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "shareToken" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlbumFollow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AlbumFollow_userId_idx" ON "AlbumFollow"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "AlbumFollow_albumId_userId_key" ON "AlbumFollow"("albumId", "userId");

-- AddForeignKey
ALTER TABLE "AlbumFollow" ADD CONSTRAINT "AlbumFollow_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "Album"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Payment: print orders were replaced by the Premium subscription plan.
ALTER TABLE "Payment"
    DROP COLUMN "photoId",
    DROP COLUMN "size",
    DROP COLUMN "quantity",
    ADD COLUMN "plan" TEXT NOT NULL DEFAULT 'PREMIUM';
ALTER TABLE "Payment" ALTER COLUMN "plan" DROP DEFAULT;
