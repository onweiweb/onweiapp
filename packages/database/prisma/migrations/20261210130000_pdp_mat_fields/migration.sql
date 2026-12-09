-- Mat product sheet: score bars with a note, pre-order line, shipping text, comparison rows; site-wide trust strip.
ALTER TABLE "Product" ADD COLUMN "ratings" JSONB, ADD COLUMN "ratingNote" TEXT, ADD COLUMN "preorderNote" TEXT, ADD COLUMN "shippingText" TEXT, ADD COLUMN "compareRows" JSONB;
ALTER TABLE "SiteSetting" ADD COLUMN "trustHeading" TEXT, ADD COLUMN "trustPoints" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Copy the paddle scores into the new score bars.
UPDATE "Product" SET "ratings" = jsonb_build_array(
  jsonb_build_object('label', 'Power', 'value', "powerRating"),
  jsonb_build_object('label', 'Spin', 'value', "spinRating"),
  jsonb_build_object('label', 'Control', 'value', "controlRating"))
WHERE "powerRating" IS NOT NULL AND "spinRating" IS NOT NULL AND "controlRating" IS NOT NULL;
