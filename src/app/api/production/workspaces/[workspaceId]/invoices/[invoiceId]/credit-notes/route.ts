import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { canEditProductionJobs } from "@/lib/production-data";
import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionAdmin,
} from "@/lib/production-access";
import {
  calculateProductionInvoicePriceDifference,
  getProductionInvoiceStatus,
  validateProductionCreditNote,
} from "@/lib/production-invoice-data";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ workspaceId: string; invoiceId: string }>;
};

function createCreditNoteNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
  return `CN-${date}-${suffix}`;
}

export async function POST(request: Request, { params }: RouteContext) {
  const user = await getVerifiedProductionUser();
  if (!user) {
    return NextResponse.json({ error: "Verified account required" }, { status: 401 });
  }
  const { workspaceId, invoiceId } = await params;
  const isAdmin = isProductionAdmin(user);
  const membership = await getProductionWorkspaceMembership(user.id, workspaceId, isAdmin);
  if (!membership) {
    return NextResponse.json({ error: "Workspace access denied" }, { status: 403 });
  }
  if (!isAdmin && !canEditProductionJobs(membership.role)) {
    return NextResponse.json({ error: "Production access required" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!validateProductionCreditNote(body)) {
    return NextResponse.json({ error: "Invalid credit note details" }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const invoice = await transaction.productionInvoice.findFirst({
        where: { id: invoiceId, workspaceId },
        select: {
          id: true,
          totalAmount: true,
          amountPaid: true,
          amountCredited: true,
          amountDebited: true,
          quantity: true,
          unitPrice: true,
          vatRate: true,
        },
      });
      if (!invoice) return { error: "Invoice not found", status: 404 as const };

      let amount: Prisma.Decimal;
      let priceDifference: ReturnType<typeof calculateProductionInvoicePriceDifference> | null = null;
      let previousUnitPrice: Prisma.Decimal | null = null;
      let revisedUnitPrice: Prisma.Decimal | null = null;
      const balance = invoice.totalAmount
        .plus(invoice.amountDebited)
        .minus(invoice.amountPaid)
        .minus(invoice.amountCredited);
      if (body.type === "PRICE_DIFFERENCE") {
        const previousAdjustment = await transaction.productionCreditNote.findFirst({
          where: {
            invoiceId: invoice.id,
            adjustmentType: "PRICE_DIFFERENCE",
          },
          orderBy: [{ issuedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
          select: { revisedUnitPrice: true },
        });
        previousUnitPrice = previousAdjustment?.revisedUnitPrice ?? invoice.unitPrice;
        revisedUnitPrice = new Prisma.Decimal(body.revisedUnitPrice);
        if (revisedUnitPrice.gte(previousUnitPrice)) {
          return {
            error: "The revised unit price must be lower than the current invoice price",
            status: 409 as const,
          };
        }
        priceDifference = calculateProductionInvoicePriceDifference(
          previousUnitPrice.toString(),
          revisedUnitPrice.toString(),
          invoice.quantity,
          invoice.vatRate.toString(),
        );
        amount = new Prisma.Decimal(priceDifference.totalAmount);
      } else {
        amount = new Prisma.Decimal(body.amount);
        if (balance.lte(0) || amount.gt(balance)) {
          return { error: "Credit note exceeds the invoice's outstanding balance", status: 409 as const };
        }
      }

      const amountCredited = invoice.amountCredited.plus(amount);
      const status = getProductionInvoiceStatus(
        invoice.totalAmount.toString(),
        invoice.amountPaid.toString(),
        amountCredited.toString(),
        invoice.amountDebited.toString(),
      );
      const creditNote = await transaction.productionCreditNote.create({
        data: {
          invoiceId: invoice.id,
          createdByUserId: user.id,
          creditNoteNo: createCreditNoteNumber(),
          adjustmentType: priceDifference ? "PRICE_DIFFERENCE" : "MANUAL",
          amount,
          ...(priceDifference && previousUnitPrice && revisedUnitPrice
            ? {
                subtotalAmount: new Prisma.Decimal(priceDifference.subtotalAmount),
                vatRate: new Prisma.Decimal(priceDifference.vatRate),
                vatAmount: new Prisma.Decimal(priceDifference.vatAmount),
                previousUnitPrice,
                revisedUnitPrice,
              }
            : {}),
          reason: body.reason.trim(),
          notes: body.notes.trim(),
        },
        select: { id: true, creditNoteNo: true, amount: true, reason: true, issuedAt: true },
      });
      await transaction.productionInvoice.update({
        where: { id: invoice.id },
        data: { amountCredited, status },
      });
      return { creditNote };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      { creditNote: result.creditNote },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return NextResponse.json(
        { error: "Another invoice adjustment was recorded concurrently. Refresh and retry." },
        { status: 409 },
      );
    }
    throw error;
  }
}
