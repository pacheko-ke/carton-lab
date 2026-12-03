import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { canEditProductionJobs } from "@/lib/production-data";
import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionAdmin,
} from "@/lib/production-access";
import {
  getProductionInvoiceStatus,
  validateProductionDebitNote,
} from "@/lib/production-invoice-data";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ workspaceId: string; invoiceId: string }>;
};

function createDebitNoteNumber(): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
  return `DN-${date}-${suffix}`;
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
  if (!validateProductionDebitNote(body)) {
    return NextResponse.json({ error: "Invalid debit note details" }, { status: 400 });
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
        },
      });
      if (!invoice) return { error: "Invoice not found", status: 404 as const };

      const amount = new Prisma.Decimal(body.amount);
      const amountDebited = invoice.amountDebited.plus(amount);
      const adjustedTotal = invoice.totalAmount.plus(amountDebited);
      if (adjustedTotal.gt("999999999999.99")) {
        return { error: "Debit note exceeds the supported invoice amount", status: 400 as const };
      }

      const status = getProductionInvoiceStatus(
        invoice.totalAmount.toString(),
        invoice.amountPaid.toString(),
        invoice.amountCredited.toString(),
        amountDebited.toString(),
      );
      const debitNote = await transaction.productionDebitNote.create({
        data: {
          invoiceId: invoice.id,
          createdByUserId: user.id,
          debitNoteNo: createDebitNoteNumber(),
          amount,
          reason: body.reason.trim(),
          notes: body.notes.trim(),
        },
        select: { id: true, debitNoteNo: true, amount: true, reason: true, issuedAt: true },
      });
      await transaction.productionInvoice.update({
        where: { id: invoice.id },
        data: { amountDebited, status },
      });
      return { debitNote };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(
      { debitNote: result.debitNote },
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
