-- Storefront photos staff can replace from admin (Site photos, owner 2026-12-10). Additive.
-- CreateEnum
CREATE TYPE "PhotoFocus" AS ENUM ('CENTER', 'TOP', 'BOTTOM', 'LEFT', 'RIGHT');

-- CreateTable
CREATE TABLE "SitePhoto" (
    "slot" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "mobileImageUrl" TEXT,
    "altText" TEXT,
    "focus" "PhotoFocus" NOT NULL DEFAULT 'CENTER',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByStaffId" TEXT,

    CONSTRAINT "SitePhoto_pkey" PRIMARY KEY ("slot")
);

