import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateProductionInvoiceTax,
  calculateProductionInvoicePriceDifference,
  DEFAULT_PRODUCTION_VAT_RATE,
  validateProductionDebitNote,
  getProductionInvoiceStatus,
  validateProductionCreditNote,
  validateProductionInvoice,
  validateProductionInvoicePayment,
} from "../src/lib/production-invoice-data.ts";

test("applies default VAT to taxable invoices and none to exempt invoices", () => {
  assert.equal(DEFAULT_PRODUCTION_VAT_RATE, 16);
  assert.deepEqual(calculateProductionInvoiceTax("100.00", false), {
    vatRate: "16.00",
    vatAmount: "16.00",
    totalAmount: "116.00",
  });
  assert.deepEqual(calculateProductionInvoiceTax("100.00", true), {
    vatRate: "0.00",
    vatAmount: "0.00",
    totalAmount: "100.00",
  });
  assert.deepEqual(calculateProductionInvoiceTax("0.05", false), {
    vatRate: "16.00",
    vatAmount: "0.01",
    totalAmount: "0.06",
  });
});

test("calculates price-difference credits from rounded invoice subtotals and VAT", () => {
  assert.deepEqual(
    calculateProductionInvoicePriceDifference("10.00", "8.00", 10, "16.00"),
    {
      subtotalAmount: "20.00",
      vatRate: "16.00",
      vatAmount: "3.20",
      totalAmount: "23.20",
    },
  );
  assert.deepEqual(
    calculateProductionInvoicePriceDifference("10.00", "8.00", 10, "0.00"),
    {
      subtotalAmount: "20.00",
      vatRate: "0.00",
      vatAmount: "0.00",
      totalAmount: "20.00",
    },
  );
  assert.deepEqual(
    calculateProductionInvoicePriceDifference("0.0050", "0.0049", 1, "16.00"),
    {
      subtotalAmount: "0.01",
      vatRate: "16.00",
      vatAmount: "0.00",
      totalAmount: "0.01",
    },
  );
  assert.throws(() => calculateProductionInvoicePriceDifference("10.00", "10.00", 1, "16.00"));
});

test("validates invoice dispatch, due date, currency, and unit price", () => {
  const invoice = {
    dispatchId: "dispatch-1",
    dueDate: "2026-12-24",
    currency: "KES",
    unitPrice: "12.3456",
  };
  assert.equal(validateProductionInvoice(invoice), true);
  assert.equal(validateProductionInvoice({ ...invoice, dueDate: "2026-02-30" }), false);
  assert.equal(validateProductionInvoice({ ...invoice, currency: "GBP" }), false);
  assert.equal(validateProductionInvoice({ ...invoice, unitPrice: "0" }), false);
  assert.equal(validateProductionInvoice({ ...invoice, unitPrice: "12.34567" }), false);
});

test("validates partial-payment audit details and monetary precision", () => {
  const payment = {
    amount: "2500.50",
    method: "MPESA",
    reference: "AB12CD34",
    notes: "",
    paidAt: "2026-11-24",
  };
  assert.equal(validateProductionInvoicePayment(payment), true);
  assert.equal(validateProductionInvoicePayment({ ...payment, amount: "0" }), false);
  assert.equal(validateProductionInvoicePayment({ ...payment, amount: "10.999" }), false);
  assert.equal(validateProductionInvoicePayment({ ...payment, method: "CRYPTO" }), false);
  assert.equal(validateProductionInvoicePayment({ ...payment, paidAt: "2026-02-30" }), false);
});

test("requires a reason and valid amount for credit notes", () => {
  const creditNote = { amount: "150.00", reason: "Damaged cartons", notes: "Agreed with customer" };
  assert.equal(validateProductionCreditNote(creditNote), true);
  assert.equal(validateProductionCreditNote({ ...creditNote, amount: "0" }), false);
  assert.equal(validateProductionCreditNote({ ...creditNote, reason: " " }), false);
  assert.equal(validateProductionCreditNote({
    type: "PRICE_DIFFERENCE",
    revisedUnitPrice: "80.25",
    reason: "Agreed price reduction",
    notes: "",
  }), true);
  assert.equal(validateProductionCreditNote({
    type: "PRICE_DIFFERENCE",
    revisedUnitPrice: "-1",
    reason: "Invalid",
    notes: "",
  }), false);
});

test("validates debit-note details", () => {
  const debitNote = { amount: "150.00", reason: "Additional delivery", notes: "" };
  assert.equal(validateProductionDebitNote(debitNote), true);
  assert.equal(validateProductionDebitNote({ ...debitNote, amount: "0" }), false);
  assert.equal(validateProductionDebitNote({ ...debitNote, reason: " " }), false);
});

test("derives invoice settlement status from exact cents and debit notes", () => {
  assert.equal(getProductionInvoiceStatus("100.00", "0.00", "0.00"), "OPEN");
  assert.equal(getProductionInvoiceStatus("100.00", "25.00", "10.00"), "PARTIALLY_PAID");
  assert.equal(getProductionInvoiceStatus("100.00", "90.00", "10.00"), "PAID");
  assert.equal(getProductionInvoiceStatus("100.00", "0.00", "100.00"), "CREDITED");
  assert.equal(getProductionInvoiceStatus("100.00", "100.00", "0.00", "20.00"), "PARTIALLY_PAID");
  assert.equal(getProductionInvoiceStatus("100.00", "120.00", "0.00", "20.00"), "PAID");
  assert.equal(getProductionInvoiceStatus("100.00", "100.00", "20.00"), "PAID");
  assert.equal(getProductionInvoiceStatus("100.00", "0.00", "120.00"), "CREDITED");
  assert.equal(getProductionInvoiceStatus("100.00", "50.01", "50.00"), "PAID");
  assert.throws(() => getProductionInvoiceStatus("100.00", "-1.00", "0.00"));
});
