-- Orders remember where the shopper came from (sales by source) and the browser details Meta's Conversions API needs to report the purchase (owner, 2026-12-11). Additive only.
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "landingPage" TEXT,
ADD COLUMN     "metaAds" JSONB,
ADD COLUMN     "referrerHost" TEXT,
ADD COLUMN     "utmCampaign" TEXT,
ADD COLUMN     "utmContent" TEXT,
ADD COLUMN     "utmMedium" TEXT,
ADD COLUMN     "utmSource" TEXT;
