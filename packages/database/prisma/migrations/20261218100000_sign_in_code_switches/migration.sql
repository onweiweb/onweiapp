-- AlterTable
ALTER TABLE "SiteSetting" ADD COLUMN     "signInEmail" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "signInSms" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "signInWhatsapp" BOOLEAN NOT NULL DEFAULT true;
