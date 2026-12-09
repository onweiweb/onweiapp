-- Product page feedback (2026-12-09): title line, feature chips, warranty line, and photos/videos on reviews. Additive only.
ALTER TABLE "Product" ADD COLUMN "subtitle" TEXT,
ADD COLUMN "featureChips" JSONB,
ADD COLUMN "warrantyText" TEXT;

ALTER TABLE "Review" ADD COLUMN "mediaUrls" TEXT[] DEFAULT ARRAY[]::TEXT[];
