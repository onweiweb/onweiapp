-- When everyone else (not just Insiders) can buy, shown on the waitlist page. Null hides it.
ALTER TABLE "SiteSetting" ADD COLUMN     "publicLaunchAt" TIMESTAMP(3);
