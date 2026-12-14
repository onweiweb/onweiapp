-- "Show this code on product pages" tick for the Offers & gifts row; off for every existing coupon.
ALTER TABLE "Coupon" ADD COLUMN     "showOnProductPage" BOOLEAN NOT NULL DEFAULT false;
