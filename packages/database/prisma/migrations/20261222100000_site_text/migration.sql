-- Site text, layouts and publish history: staff edit storefront words, menus and section order (additive only).
-- CreateTable
CREATE TABLE "SiteText" (
    "key" TEXT NOT NULL,
    "value" TEXT,
    "draft" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByStaffId" TEXT,

    CONSTRAINT "SiteText_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SiteLayout" (
    "page" TEXT NOT NULL,
    "sections" JSONB,
    "draft" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByStaffId" TEXT,

    CONSTRAINT "SiteLayout_pkey" PRIMARY KEY ("page")
);

-- CreateTable
CREATE TABLE "SiteContentVersion" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "staffUserId" TEXT,
    "note" TEXT,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "SiteContentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SiteContentVersion_createdAt_idx" ON "SiteContentVersion"("createdAt");

