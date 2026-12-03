import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionAdmin,
} from "@/lib/production-access";
import { canEditProductionDispatch } from "@/lib/production-data";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ workspaceId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const user = await getVerifiedProductionUser();
  if (!user) {
    return NextResponse.json({ error: "Verified account required" }, { status: 401 });
  }

  const { workspaceId } = await params;
  const isAdmin = isProductionAdmin(user);
  const membership = await getProductionWorkspaceMembership(user.id, workspaceId, isAdmin);
  if (!membership) {
    return NextResponse.json({ error: "Workspace access denied" }, { status: 403 });
  }
  if (!isAdmin && !canEditProductionDispatch(membership.role)) {
    return NextResponse.json({ error: "Dispatch edit access required" }, { status: 403 });
  }

  const [routes, drivers, vehicles] = await Promise.all([
    prisma.productionDeliveryRoute.findMany({
      where: { workspaceId },
      orderBy: [{ name: "asc" }, { destination: "asc" }],
      select: { id: true, name: true, destination: true },
    }),
    prisma.productionDeliveryDriver.findMany({
      where: { workspaceId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, phone: true, licenseNumber: true },
    }),
    prisma.productionDeliveryVehicle.findMany({
      where: { workspaceId },
      orderBy: { registration: "asc" },
      select: { id: true, registration: true, makeModel: true, capacity: true },
    }),
  ]);
  return NextResponse.json(
    { routes, drivers, vehicles },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
