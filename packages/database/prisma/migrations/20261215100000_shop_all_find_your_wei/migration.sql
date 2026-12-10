-- Switch for the "Find your wei" quiz box on Shop all (owner, 2026-12-10). Off by default.
ALTER TABLE "SiteSetting" ADD COLUMN "showFindYourWei" BOOLEAN NOT NULL DEFAULT false;
