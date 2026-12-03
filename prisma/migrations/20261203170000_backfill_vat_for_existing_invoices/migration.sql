WITH taxable_invoices AS (
  SELECT
    "id",
    "subtotalAmount",
    ROUND("subtotalAmount" * 0.16, 2) AS "vatAmount"
  FROM "ProductionInvoice"
  WHERE "vatExempt" = FALSE
    AND "vatRate" = 0
)
UPDATE "ProductionInvoice" AS invoice
SET
  "vatRate" = 16,
  "vatAmount" = taxable."vatAmount",
  "totalAmount" = taxable."subtotalAmount" + taxable."vatAmount",
  "status" = CASE
    WHEN invoice."amountPaid" + invoice."amountCredited" =
      taxable."subtotalAmount" + taxable."vatAmount"
      THEN CASE WHEN invoice."amountPaid" = 0 THEN 'CREDITED' ELSE 'PAID' END
    WHEN invoice."amountPaid" = 0 THEN 'OPEN'
    ELSE 'PARTIALLY_PAID'
  END
FROM taxable_invoices AS taxable
WHERE invoice."id" = taxable."id";
