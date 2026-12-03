ALTER TABLE "ProductionCreditNote"
ADD COLUMN "adjustmentType" TEXT NOT NULL DEFAULT 'MANUAL',
ADD COLUMN "subtotalAmount" DECIMAL(14, 2),
ADD COLUMN "vatRate" DECIMAL(5, 2),
ADD COLUMN "vatAmount" DECIMAL(14, 2),
ADD COLUMN "previousUnitPrice" DECIMAL(14, 4),
ADD COLUMN "revisedUnitPrice" DECIMAL(14, 4);

ALTER TABLE "ProductionCreditNote"
ADD CONSTRAINT "ProductionCreditNote_adjustment_type_check" CHECK (
  "adjustmentType" IN ('MANUAL', 'PRICE_DIFFERENCE')
);

ALTER TABLE "ProductionCreditNote"
ADD CONSTRAINT "ProductionCreditNote_price_difference_check" CHECK (
  (
    "adjustmentType" = 'MANUAL' AND
    "subtotalAmount" IS NULL AND
    "vatRate" IS NULL AND
    "vatAmount" IS NULL AND
    "previousUnitPrice" IS NULL AND
    "revisedUnitPrice" IS NULL
  ) OR (
    "adjustmentType" = 'PRICE_DIFFERENCE' AND
    "subtotalAmount" IS NOT NULL AND
    "vatRate" IS NOT NULL AND
    "vatAmount" IS NOT NULL AND
    "previousUnitPrice" IS NOT NULL AND
    "revisedUnitPrice" IS NOT NULL AND
    "subtotalAmount" > 0 AND
    "vatRate" >= 0 AND
    "vatRate" <= 100 AND
    "vatAmount" >= 0 AND
    "previousUnitPrice" > "revisedUnitPrice" AND
    "revisedUnitPrice" >= 0 AND
    "amount" = "subtotalAmount" + "vatAmount"
  )
);

ALTER TABLE "ProductionInvoice"
DROP CONSTRAINT "ProductionInvoice_amount_check";

ALTER TABLE "ProductionInvoice"
ADD CONSTRAINT "ProductionInvoice_amount_check" CHECK (
  "quantity" > 0 AND
  "unitPrice" > 0 AND
  "totalAmount" > 0 AND
  "amountPaid" >= 0 AND
  "amountCredited" >= 0 AND
  "amountDebited" >= 0
);

ALTER TABLE "ProductionInvoice"
DROP CONSTRAINT "ProductionInvoice_amount_check";

ALTER TABLE "ProductionInvoice"
ADD CONSTRAINT "ProductionInvoice_amount_check" CHECK (
  "quantity" > 0 AND
  "unitPrice" > 0 AND
  "totalAmount" > 0 AND
  "amountPaid" >= 0 AND
  "amountCredited" >= 0 AND
  "amountDebited" >= 0
);

ALTER TABLE "ProductionInvoice"
DROP CONSTRAINT "ProductionInvoice_balance_status_check";

ALTER TABLE "ProductionInvoice"
ADD CONSTRAINT "ProductionInvoice_balance_status_check" CHECK (
  ("status" = 'OPEN' AND "amountPaid" = 0 AND "amountCredited" < "totalAmount" + "amountDebited") OR
  ("status" = 'PARTIALLY_PAID' AND "amountPaid" > 0 AND "amountPaid" + "amountCredited" < "totalAmount" + "amountDebited") OR
  ("status" = 'PAID' AND "amountPaid" > 0 AND "amountPaid" + "amountCredited" >= "totalAmount" + "amountDebited") OR
  ("status" = 'CREDITED' AND "amountPaid" = 0 AND "amountCredited" >= "totalAmount" + "amountDebited")
);
