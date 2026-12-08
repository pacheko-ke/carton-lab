import {
  canEditProductionJobs,
  canEditProductionPlanning,
  canViewProductionPlanning,
} from "@/lib/production-data";
import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionAdmin,
} from "@/lib/production-access";
import { prisma } from "@/lib/prisma";
import { processProductionAutopilotOrders } from "@/lib/production-autopilot";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ workspaceId: string }> };

async function authorize(workspaceId: string, edit: boolean) {
  const user = await getVerifiedProductionUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Verified account required" }, { status: 401 }) };
  }
  const isAdmin = isProductionAdmin(user);
  const membership = await getProductionWorkspaceMembership(user.id, workspaceId, isAdmin);
  if (!membership) {
    return { response: NextResponse.json({ error: "Workspace access denied" }, { status: 403 }) };
  }
  const permitted = isAdmin || (edit
    ? canEditProductionJobs(membership.role) || canEditProductionPlanning(membership.role)
    : canViewProductionPlanning(membership.role));
  if (!permitted) {
    return { response: NextResponse.json({ error: "Production access denied" }, { status: 403 }) };
  }
  return { user, isAdmin };
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { workspaceId } = await params;
  const access = await authorize(workspaceId, false);
  if ("response" in access) return access.response;
  const company = await prisma.company.findUnique({
    where: { id: workspaceId },
    select: { productionAutopilotEnabled: true },
  });
  return NextResponse.json(
    { enabled: company?.productionAutopilotEnabled ?? false, supported: Boolean(company) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { workspaceId } = await params;
  const access = await authorize(workspaceId, true);
  if ("response" in access) return access.response;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("enabled" in body) || typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "Autopilot enabled state must be true or false" }, { status: 400 });
  }
  const updated = await prisma.company.updateMany({
    where: { id: workspaceId },
    data: { productionAutopilotEnabled: body.enabled },
  });
  if (!updated.count) {
    return NextResponse.json({ error: "Autopilot settings are only available for company workspaces" }, { status: 404 });
  }
  let plannedOrders = 0;
  let planProcessingPending = false;
  if (body.enabled) {
    try {
      plannedOrders = await processProductionAutopilotOrders(workspaceId);
    } catch (error) {
      planProcessingPending = true;
      console.error("Production Autopilot could not process pending orders.", error);
    }
  }
  return NextResponse.json(
    { enabled: body.enabled, supported: true, plannedOrders, planProcessingPending },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
