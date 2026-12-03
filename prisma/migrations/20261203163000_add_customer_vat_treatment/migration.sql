ALTER TABLE "ProductionCustomer"
ADD COLUMN "vatExempt" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ProductionInvoice"
ADD COLUMN "vatExempt" BOOLEAN NOT NULL DEFAULT false;
