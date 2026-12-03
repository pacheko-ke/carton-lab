export const PRODUCTION_INVOICE_CURRENCIES = ["KES", "USD", "EUR"] as const;
export const DEFAULT_PRODUCTION_VAT_RATE = 16;
export const PRODUCTION_INVOICE_STATUSES = [
  "OPEN",
  "PARTIALLY_PAID",
  "PAID",
  "CREDITED",
] as const;
export const PRODUCTION_PAYMENT_METHODS = [
  "CASH",
  "BANK_TRANSFER",
  "MPESA",
  "CARD",
  "CHEQUE",
  "OTHER",
] as const;

export type ProductionInvoiceStatus =
  (typeof PRODUCTION_INVOICE_STATUSES)[number];

export type ProductionCreditNoteType = "MANUAL" | "PRICE_DIFFERENCE";

export type ProductionInvoiceInput = {
  dispatchId: string;
  dueDate: string;
  currency: (typeof PRODUCTION_INVOICE_CURRENCIES)[number];
  unitPrice: string;
};

export type ProductionInvoicePaymentInput = {
  amount: string;
  method: (typeof PRODUCTION_PAYMENT_METHODS)[number];
  reference: string;
  notes: string;
  paidAt: string;
};

export type ProductionCreditNoteInput =
  | {
      type: "PRICE_DIFFERENCE";
      revisedUnitPrice: string;
      reason: string;
      notes: string;
    }
  | {
      type?: "MANUAL";
      amount: string;
      reason: string;
      notes: string;
    };

export type ProductionDebitNoteInput = {
  amount: string;
  reason: string;
  notes: string;
};

export function isProductionInvoiceCurrency(
  value: string,
): value is (typeof PRODUCTION_INVOICE_CURRENCIES)[number] {
  return PRODUCTION_INVOICE_CURRENCIES.some((currency) => currency === value);
}

export function isProductionPaymentMethod(
  value: string,
): value is (typeof PRODUCTION_PAYMENT_METHODS)[number] {
  return PRODUCTION_PAYMENT_METHODS.some((method) => method === value);
}

export function isProductionCreditNoteType(
  value: string,
): value is ProductionCreditNoteType {
  return value === "MANUAL" || value === "PRICE_DIFFERENCE";
}

function moneyInCents(value: string): bigint {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new Error("Invoice ledger contains an invalid monetary amount.");
  }
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt("100") + BigInt(fraction.padEnd(2, "0"));
}

function formatMoneyInCents(value: bigint): string {
  return `${value / BigInt("100")}.${String(value % BigInt("100")).padStart(2, "0")}`;
}

export function calculateProductionInvoiceTax(subtotalAmount: string, vatExempt: boolean) {
  const subtotalCents = moneyInCents(subtotalAmount);
  if (subtotalCents <= BigInt("0")) {
    throw new Error("Invoice subtotal must be greater than zero.");
  }
  const vatRate = vatExempt ? 0 : DEFAULT_PRODUCTION_VAT_RATE;
  const vatCents = (subtotalCents * BigInt(vatRate) + BigInt("50")) / BigInt("100");

  return {
    vatRate: `${vatRate}.00`,
    vatAmount: formatMoneyInCents(vatCents),
    totalAmount: formatMoneyInCents(subtotalCents + vatCents),
  };
}

function unitPriceInTenThousandths(value: string): bigint {
  if (!/^\d+(\.\d{1,4})?$/.test(value)) {
    throw new Error("Invoice contains an invalid unit price.");
  }
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * BigInt("10000") + BigInt(fraction.padEnd(4, "0"));
}

export function calculateProductionInvoicePriceDifference(
  previousUnitPrice: string,
  revisedUnitPrice: string,
  quantity: number,
  vatRate: string,
) {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new Error("Invoice contains an invalid quantity.");
  }
  const previousPrice = unitPriceInTenThousandths(previousUnitPrice);
  const revisedPrice = unitPriceInTenThousandths(revisedUnitPrice);
  if (revisedPrice >= previousPrice) {
    throw new Error("The revised unit price must be lower than the current price.");
  }
  const previousSubtotalCents =
    (previousPrice * BigInt(quantity) + BigInt("50")) /
    BigInt("100");
  const revisedSubtotalCents =
    (revisedPrice * BigInt(quantity) + BigInt("50")) /
    BigInt("100");
  const subtotalCents = previousSubtotalCents - revisedSubtotalCents;
  if (subtotalCents <= BigInt("0")) {
    throw new Error("The price reduction is too small to change the rounded invoice total.");
  }
  const vatRateCents = moneyInCents(vatRate);
  if (vatRateCents < BigInt("0") || vatRateCents > BigInt("10000")) {
    throw new Error("Invoice contains an invalid VAT rate.");
  }
  const previousVatCents =
    (previousSubtotalCents * vatRateCents + BigInt("5000")) / BigInt("10000");
  const revisedVatCents =
    (revisedSubtotalCents * vatRateCents + BigInt("5000")) / BigInt("10000");
  const vatCents = previousVatCents - revisedVatCents;

  return {
    subtotalAmount: formatMoneyInCents(subtotalCents),
    vatRate: formatMoneyInCents(vatRateCents),
    vatAmount: formatMoneyInCents(vatCents),
    totalAmount: formatMoneyInCents(subtotalCents + vatCents),
  };
}

export function getProductionInvoiceStatus(
  totalAmount: string,
  amountPaid: string,
  amountCredited: string,
  amountDebited = "0.00",
): ProductionInvoiceStatus {
  const debited = moneyInCents(amountDebited);
  const total = moneyInCents(totalAmount) + debited;
  const paid = moneyInCents(amountPaid);
  const credited = moneyInCents(amountCredited);
  const zero = BigInt("0");
  if (
    total <= zero ||
    paid < zero ||
    credited < zero ||
    debited < zero
  ) {
    throw new Error("Invoice ledger contains an invalid monetary amount.");
  }
  if (paid + credited >= total) return paid === zero ? "CREDITED" : "PAID";
  return paid === zero ? "OPEN" : "PARTIALLY_PAID";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isMoney(value: unknown, maximum: number, precision: number): value is string {
  if (typeof value !== "string") return false;
  const pattern = precision === 2
    ? /^(0|[1-9]\d*)(\.\d{1,2})?$/
    : /^(0|[1-9]\d*)(\.\d{1,4})?$/;
  if (!pattern.test(value)) return false;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 && amount <= maximum;
}

function isNonEmptyString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && Boolean(value.trim()) && value.length <= maximum;
}

function isBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.length <= maximum;
}

export function validateProductionInvoice(value: unknown): value is ProductionInvoiceInput {
  if (!isRecord(value)) return false;
  return (
    isNonEmptyString(value.dispatchId, 100) &&
    isValidDate(value.dueDate) &&
    typeof value.currency === "string" &&
    isProductionInvoiceCurrency(value.currency) &&
    isMoney(value.unitPrice, 9_999_999_999.9999, 4)
  );
}

export function validateProductionInvoicePayment(
  value: unknown,
): value is ProductionInvoicePaymentInput {
  if (!isRecord(value)) return false;
  return (
    isMoney(value.amount, 999_999_999_999.99, 2) &&
    typeof value.method === "string" &&
    isProductionPaymentMethod(value.method) &&
    isBoundedString(value.reference, 120) &&
    isBoundedString(value.notes, 500) &&
    isValidDate(value.paidAt)
  );
}

export function validateProductionCreditNote(
  value: unknown,
): value is ProductionCreditNoteInput {
  if (!isRecord(value)) return false;
  const detailsAreValid =
    isNonEmptyString(value.reason, 500) &&
    isBoundedString(value.notes, 500);
  if (!detailsAreValid) return false;
  if (value.type === "PRICE_DIFFERENCE") {
    return isUnitPrice(value.revisedUnitPrice);
  }
  if (value.type !== undefined && value.type !== "MANUAL") return false;
  return isMoney(value.amount, 999_999_999_999.99, 2);
}

function isUnitPrice(value: unknown): value is string {
  if (typeof value !== "string" || !/^(0|[1-9]\d*)(\.\d{1,4})?$/.test(value)) {
    return false;
  }
  const amount = Number(value);
  return Number.isFinite(amount) && amount <= 9_999_999_999.9999;
}

export function validateProductionDebitNote(
  value: unknown,
): value is ProductionDebitNoteInput {
  if (!isRecord(value)) return false;
  return (
    isMoney(value.amount, 999_999_999_999.99, 2) &&
    isNonEmptyString(value.reason, 500) &&
    isBoundedString(value.notes, 500)
  );
}
