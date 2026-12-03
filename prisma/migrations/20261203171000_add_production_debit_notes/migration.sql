ALTER TABLE "ProductionInvoice"
ADD COLUMN "amountDebited" DECIMAL(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE "ProductionInvoice"
DROP CONSTRAINT "ProductionInvoice_amount_check";

ALTER TABLE "ProductionInvoice"
ADD CONSTRAINT "ProductionInvoice_amount_check" CHECK (
  "quantity" > 0 AND
  "unitPrice" > 0 AND
  "totalAmount" > 0 AND
  "amountPaid" >= 0 AND
  "amountCredited" >= 0 AND
  "amountDebited" >= 0 AND
  "amountPaid" + "amountCredited" <= "totalAmount" + "amountDebited"
);

ALTER TABLE "ProductionInvoice"
DROP CONSTRAINT "ProductionInvoice_balance_status_check";

ALTER TABLE "ProductionInvoice"
ADD CONSTRAINT "ProductionInvoice_balance_status_check" CHECK (
  ("status" = 'OPEN' AND "amountPaid" = 0 AND "amountCredited" < "totalAmount" + "amountDebited") OR
  ("status" = 'PARTIALLY_PAID' AND "amountPaid" > 0 AND "amountPaid" + "amountCredited" < "totalAmount" + "amountDebited") OR
  ("status" = 'PAID' AND "amountPaid" > 0 AND "amountPaid" + "amountCredited" = "totalAmount" + "amountDebited") OR
  ("status" = 'CREDITED' AND "amountPaid" = 0 AND "amountCredited" = "totalAmount" + "amountDebited")
);

CREATE TABLE "ProductionDebitNote" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "createdByUserId" TEXT,
  "debitNoteNo" TEXT NOT NULL,
  "amount" DECIMAL(14, 2) NOT NULL,
  "reason" TEXT NOT NULL,
  "notes" TEXT NOT NULL DEFAULT '',
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductionDebitNote_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductionDebitNote_amount_check" CHECK ("amount" > 0 AND length(trim("reason")) > 0)
);

CREATE UNIQUE INDEX "ProductionDebitNote_debitNoteNo_key"
ON "ProductionDebitNote"("debitNoteNo");

CREATE INDEX "ProductionDebitNote_invoiceId_issuedAt_idx"
ON "ProductionDebitNote"("invoiceId", "issuedAt");

ALTER TABLE "ProductionDebitNote"
ADD CONSTRAINT "ProductionDebitNote_invoiceId_fkey"
FOREIGN KEY ("invoiceId") REFERENCES "ProductionInvoice"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProductionDebitNote"
ADD CONSTRAINT "ProductionDebitNote_createdByUserId_fkey"
FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
