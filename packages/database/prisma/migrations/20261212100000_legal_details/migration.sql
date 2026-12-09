-- Company and Grievance Officer details for the footer, Contact and Terms; country of origin per product.
ALTER TABLE "SiteSetting" ADD COLUMN "companyName" TEXT, ADD COLUMN "companyCin" TEXT, ADD COLUMN "registeredAddress" TEXT, ADD COLUMN "grievanceOfficerName" TEXT, ADD COLUMN "grievanceOfficerTitle" TEXT, ADD COLUMN "grievanceOfficerEmail" TEXT, ADD COLUMN "grievanceOfficerPhone" TEXT;
ALTER TABLE "Product" ADD COLUMN "countryOfOrigin" TEXT;
