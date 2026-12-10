-- Review request email after delivery (owner, 2026-12-10): when it was sent, so each order gets it once.
ALTER TABLE "Order" ADD COLUMN "reviewRequestedAt" TIMESTAMP(3);
