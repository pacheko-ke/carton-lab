import { canBookProductionOrders, validateProductionItem } from "@/lib/production-data";
import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionDesigner,
  isProductionAdmin,
} from "@/lib/production-access";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

type RouteContext = {
  params: Promise<{ workspaceId: string; itemId: string }>;
};

const itemSelection = {
  id: true,
  itemCode: true,
  customerId: true,
  active: true,
  name: true,
  boxType: true,
  closureType: true,
  topLiner: true,
  medium: true,
  bottomLiner: true,
  length: true,
  width: true,
  height: true,
  unit: true,
} as const;

export async function PATCH(request: Request, { params }: RouteContext) {
  const { workspaceId, itemId } = await params;
  const user = await getVerifiedProductionUser();
  if (!user) {
    return NextResponse.json({ error: "Verified account required" }, { status: 401 });
  }

  const isAdmin = isProductionAdmin(user);
  if (!isAdmin && await isProductionDesigner(user.id)) {
    return NextResponse.json({ error: "Designer access is limited to Origination" }, { status: 403 });
  }
  const membership = await getProductionWorkspaceMembership(user.id, workspaceId, isAdmin);
  if (!membership) {
    return NextResponse.json({ error: "Workspace access denied" }, { status: 403 });
  }
  if (!isAdmin && !canBookProductionOrders(membership.role)) {
    return NextResponse.json({ error: "Order Booker role required" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "active" in body &&
    Object.keys(body).length === 1 &&
    typeof body.active === "boolean"
  ) {
    if (!isAdmin) {
      return NextResponse.json({ error: "Administrator access required" }, { status: 403 });
    }
    const existingItem = await prisma.productionItem.findFirst({
      where: { id: itemId, workspaceId },
      select: { id: true },
    });
    if (!existingItem) {
      return NextResponse.json({ error: "Product not found in this workspace" }, { status: 404 });
    }
    const updatedItem = await prisma.productionItem.update({
      where: { id: itemId },
      data: { active: body.active },
      select: itemSelection,
    });
    return NextResponse.json(
      { item: updatedItem },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (!validateProductionItem(body)) {
    return NextResponse.json({ error: "Invalid item details" }, { status: 400 });
  }

  const [item, customer] = await Promise.all([
    prisma.productionItem.findFirst({
      where: { id: itemId, workspaceId },
      select: { id: true },
    }),
    prisma.productionCustomer.findFirst({
      where: { id: body.customerId, workspaceId, active: true },
      select: { id: true },
    }),
  ]);
  if (!item) {
    return NextResponse.json({ error: "Product not found in this workspace" }, { status: 404 });
  }
  if (!customer) {
    return NextResponse.json({ error: "Select a customer from the shared catalog" }, { status: 404 });
  }

  const updatedItem = await prisma.productionItem.update({
    where: { id: itemId },
    data: {
      customerId: customer.id,
      name: body.name.trim(),
      boxType: body.boxType.trim(),
      closureType: body.closureType,
      topLiner: body.topLiner.trim(),
      medium: body.medium.trim(),
      bottomLiner: body.bottomLiner.trim(),
      length: body.length.trim(),
      width: body.width.trim(),
      height: body.height.trim(),
      unit: body.unit,
    },
    select: itemSelection,
  });

  return NextResponse.json(
    { item: updatedItem },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
