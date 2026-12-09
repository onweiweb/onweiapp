-- Trust strip per sport: each category carries its own heading and points.
ALTER TABLE "Category" ADD COLUMN "trustHeading" TEXT, ADD COLUMN "trustPoints" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Start every category with the site-wide strip it replaces.
UPDATE "Category" SET "trustHeading" = s."trustHeading", "trustPoints" = s."trustPoints"
FROM "SiteSetting" s WHERE s."id" = 'singleton';
