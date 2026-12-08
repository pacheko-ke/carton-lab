import {
  canBookProductionOrders,
  validateProductionCustomerCreation,
} from "@/lib/production-data";
import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionDesigner,
  isProductionAdmin,
} from "@/lib/production-access";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const customerSelection = {
  id: true,
  workspaceId: true,
  name: true,
  active: true,
  kraPin: true,
  vatExempt: true,
  contactPerson: true,
  phone: true,
  email: true,
  address: true,
} as const;

async function getOrderBooker(workspaceId: string) {
  const user = await getVerifiedProductionUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Verified account required" }, { status: 401 }) };
  }

  const isAdmin = isProductionAdmin(user);
  if (!isAdmin && await isProductionDesigner(user.id)) {
    return {
      response: NextResponse.json({ error: "Designer access is limited to Origination" }, { status: 403 }),
    };
  }
  const membership = await getProductionWorkspaceMembership(user.id, workspaceId, isAdmin);
  if (!membership) {
    return { response: NextResponse.json({ error: "Workspace access denied" }, { status: 403 }) };
  }
  if (!isAdmin && !canBookProductionOrders(membership.role)) {
    return { response: NextResponse.json({ error: "Order Booker role required" }, { status: 403 }) };
  }

  return { user };
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { workspaceId } = await params;
  const access = await getOrderBooker(workspaceId);
  if ("response" in access) return access.response;

  const customers = await prisma.productionCustomer.findMany({
    where: { workspaceId, active: true },
    orderBy: [{ name: "asc" }, { createdAt: "desc" }],
    select: customerSelection,
  });
  return NextResponse.json(
    { customers },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  const { workspaceId } = await params;
  const access = await getOrderBooker(workspaceId);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!validateProductionCustomerCreation(body)) {
    return NextResponse.json(
      { error: "All customer details are required and email must be valid" },
      { status: 400 },
    );
  }

  const customer = await prisma.productionCustomer.create({
    data: {
      workspaceId,
      createdByUserId: access.user.id,
      name: body.name.trim(),
      kraPin: body.kraPin?.trim().toUpperCase() || null,
      vatExempt: body.vatExempt ?? false,
      contactPerson: body.contactPerson.trim() || null,
      phone: body.phone.trim() || null,
      email: body.email.trim().toLowerCase() || null,
      address: body.address.trim() || null,
    },
    select: customerSelection,
  });
  return NextResponse.json(
    { customer },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
}
