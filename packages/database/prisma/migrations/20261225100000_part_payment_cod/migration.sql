-- Part payment cash on delivery: advance and fee settings, per order type switches for both cash options, and the advance asked on each order (additive only).
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "codAdvance" DECIMAL(10,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "StoreSetting" ADD COLUMN     "codPreorderEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "partCodAdvance" DECIMAL(10,2) NOT NULL DEFAULT 199,
ADD COLUMN     "partCodEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "partCodFee" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "partCodPreorderEnabled" BOOLEAN NOT NULL DEFAULT false;
