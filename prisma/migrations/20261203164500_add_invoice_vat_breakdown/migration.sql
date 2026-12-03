ALTER TABLE "ProductionInvoice"
ADD COLUMN "subtotalAmount" DECIMAL(14, 2);

ALTER TABLE "ProductionInvoice"
ADD COLUMN "vatRate" DECIMAL(5, 2) NOT NULL DEFAULT 0,
ADD COLUMN "vatAmount" DECIMAL(14, 2) NOT NULL DEFAULT 0;

UPDATE "ProductionInvoice"
SET "subtotalAmount" = "totalAmount";

ALTER TABLE "ProductionInvoice"
ALTER COLUMN "subtotalAmount" SET NOT NULL;
