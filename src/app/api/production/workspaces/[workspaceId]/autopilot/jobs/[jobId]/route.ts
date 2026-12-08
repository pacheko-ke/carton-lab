import {
  canEditProductionJobs,
  canEditProductionPlanning,
  isProductionWorkflowStage,
  PRODUCTION_WORKFLOW_STAGES,
  isRecord,
} from "@/lib/production-data";
import {
  createProductionAutopilotPlan,
  readProductionAutopilotPlan,
  withProductionAutopilotPlan,
} from "@/lib/production-autopilot";
import {
  getProductionWorkspaceMembership,
  getVerifiedProductionUser,
  isProductionAdmin,
} from "@/lib/production-access";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ workspaceId: string; jobId: string }> };

async function authorize(workspaceId: string) {
  const user = await getVerifiedProductionUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Verified account required" }, { status: 401 }) };
  }
  const isAdmin = isProductionAdmin(user);
  const membership = await getProductionWorkspaceMembership(user.id, workspaceId, isAdmin);
  if (!membership) {
    return { response: NextResponse.json({ error: "Workspace access denied" }, { status: 403 }) };
  }
  if (!isAdmin && !canEditProductionJobs(membership.role) && !canEditProductionPlanning(membership.role)) {
    return { response: NextResponse.json({ error: "Production planning edit access required" }, { status: 403 }) };
  }
  return { user };
}

export async function POST(_request: Request, { params }: RouteContext) {
  const { workspaceId, jobId } = await params;
  const access = await authorize(workspaceId);
  if ("response" in access) return access.response;
  const job = await prisma.productionJob.findFirst({
    where: { id: jobId, workspaceId },
    select: { data: true, updatedAt: true },
  });
  if (!job) return NextResponse.json({ error: "Production job not found" }, { status: 404 });
  const data = isRecord(job.data) ? job.data : {};
  const existingPlan = readProductionAutopilotPlan(data.autopilotPlan);
  if (!existingPlan) return NextResponse.json({ error: "Autopilot draft not found" }, { status: 404 });
  if (existingPlan.status === "COMMITTED") {
    return NextResponse.json({ error: "A committed plan cannot be refreshed" }, { status: 409 });
  }
  const plan = createProductionAutopilotPlan(data);
  const updated = await prisma.productionJob.updateMany({
    where: { id: jobId, workspaceId, updatedAt: job.updatedAt },
    data: { data: withProductionAutopilotPlan(data, plan) },
  });
  if (!updated.count) {
    return NextResponse.json({ error: "The job changed while refreshing the plan. Reload and try again." }, { status: 409 });
  }
  return NextResponse.json({ refreshed: true, status: plan.status });
}

export async function PATCH(_request: Request, { params }: RouteContext) {
  const { workspaceId, jobId } = await params;
  const access = await authorize(workspaceId);
  if ("response" in access) return access.response;
  const job = await prisma.productionJob.findFirst({
    where: { id: jobId, workspaceId },
    select: {
      data: true,
      updatedAt: true,
      flag: { select: { resolvedAt: true } },
    },
  });
  if (!job) return NextResponse.json({ error: "Production job not found" }, { status: 404 });
  if (job.flag && !job.flag.resolvedAt) {
    return NextResponse.json({ error: "Resolve the active job blocker before committing this plan" }, { status: 409 });
  }
  const data = isRecord(job.data) ? job.data : {};
  const existingPlan = readProductionAutopilotPlan(data.autopilotPlan);
  if (!existingPlan) return NextResponse.json({ error: "Autopilot draft not found" }, { status: 404 });
  if (existingPlan.status === "COMMITTED") {
    return NextResponse.json({ error: "This plan has already been committed" }, { status: 409 });
  }
  const plan = createProductionAutopilotPlan(data, new Date(existingPlan.createdAt));
  if (plan.blockers.length) {
    return NextResponse.json({
      error: "Resolve the plan blockers and refresh the preview before committing",
      blockers: plan.blockers,
    }, { status: 409 });
  }
  const committedAt = new Date().toISOString();
  const currentStage = isProductionWorkflowStage(data.workflowStage)
    ? data.workflowStage
    : "Order Booking";
  const workflowStage = PRODUCTION_WORKFLOW_STAGES.indexOf(currentStage) === 0
    ? "Origination"
    : currentStage;
  const committedPlan = { ...plan, status: "COMMITTED" as const, committedAt };
  const updated = await prisma.productionJob.updateMany({
    where: { id: jobId, workspaceId, updatedAt: job.updatedAt },
    data: {
      data: withProductionAutopilotPlan({ ...data, workflowStage }, committedPlan),
    },
  });
  if (!updated.count) {
    return NextResponse.json({ error: "The job changed while committing. Reload the plan and try again." }, { status: 409 });
  }
  return NextResponse.json({ committed: true, workflowStage, committedAt });
}
