-- A pre-order lap can be for Insiders only (Insider week).
ALTER TABLE "PreorderTier" ADD COLUMN "insidersOnly" BOOLEAN NOT NULL DEFAULT false;
