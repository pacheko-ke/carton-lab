import { isRecord } from "@/lib/production-data";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type ProductionAutopilotStep = {
  stage: string;
  status: "RECEIVED" | "NEEDS_INPUT" | "NEEDS_REVIEW" | "BLOCKED" | "ROUTED";
  details: string;
};

export type ProductionAutopilotPlan = {
  version: 1;
  createdAt: string;
  committedAt: string | null;
  status: "NEEDS_INPUT" | "READY_FOR_REVIEW" | "COMMITTED";
  paperGrades: string[];
  route: string[];
  steps: ProductionAutopilotStep[];
  blockers: string[];
};

function text(data: Record<string, unknown>, key: string): string {
  return typeof data[key] === "string" ? (data[key] as string).trim() : "";
}

/** Create a reviewable route plan from a newly booked job's saved product data. */
export function createProductionAutopilotPlan(
  value: unknown,
  createdAt = new Date(),
): ProductionAutopilotPlan {
  const data = isRecord(value) ? value : {};
  const paperGrades = ["topLiner", "medium", "bottomLiner"]
    .map((key) => text(data, key))
    .filter(Boolean);
  const closure = text(data, "closureType").toLowerCase();
  const finishingOperation = closure.includes("stitch")
    ? "Stitching"
    : closure.includes("glue")
      ? "Folder Gluing"
      : "Die Cutting";
  const route = [
    "Corrugating",
    "Printing",
    ...(finishingOperation === "Die Cutting" ? [] : ["Die Cutting"]),
    finishingOperation,
    "Quality Control",
    "Packing",
  ];
  const blockers: string[] = [];
  if (paperGrades.length !== 3) {
    blockers.push("Complete the top liner, medium, and bottom liner specifications before paper booking.");
  }
  if (!text(data, "deliveryDate")) {
    blockers.push("Add a delivery date to sequence the production plan.");
  }
  if (!text(data, "closureType")) {
    blockers.push("Confirm the carton closure type before choosing the finishing route.");
  }
  const ready = blockers.length === 0;
  const steps: ProductionAutopilotStep[] = [
    { stage: "Order Booking", status: "RECEIVED", details: "Order received and job sheet created." },
    { stage: "Origination", status: "NEEDS_REVIEW", details: "Confirm artwork and print requirements." },
    {
      stage: "Paper Booking",
      status: ready ? "NEEDS_REVIEW" : "NEEDS_INPUT",
      details: paperGrades.length === 3
        ? `Book paper grades: ${paperGrades.join(" / ")}. Check reel width and available stock.`
        : "Paper specifications are incomplete.",
    },
    { stage: "Board Production", status: "BLOCKED", details: "Corrugating follows confirmed paper booking." },
    { stage: "Printing", status: "ROUTED", details: "Confirm print requirement and artwork before scheduling." },
    { stage: "Finishing", status: "ROUTED", details: `Proposed route: ${route.slice(2).join(" → ")}.` },
    { stage: "Quality Control", status: "ROUTED", details: "Inspection and release require shop-floor results." },
    { stage: "Packing & Dispatch", status: "ROUTED", details: "Packing follows quality release and dispatch booking." },
  ];
  return {
    version: 1,
    createdAt: createdAt.toISOString(),
    committedAt: null,
    status: ready ? "READY_FOR_REVIEW" : "NEEDS_INPUT",
    paperGrades,
    route,
    steps,
    blockers,
  };
}

export async function processProductionAutopilotOrders(
  workspaceId: string,
  jobIds?: string[],
): Promise<number> {
  if (jobIds && jobIds.length === 0) return 0;
  const company = await prisma.company.findUnique({
    where: { id: workspaceId },
    select: { productionAutopilotEnabled: true },
  });
  if (!company?.productionAutopilotEnabled) return 0;

  let processed = 0;
  let cursorId: string | undefined;
  while (true) {
    const jobs = await prisma.productionJob.findMany({
      where: {
        workspaceId,
        data: { path: ["workflowStage"], equals: "Order Booking" },
        ...(jobIds?.length ? { id: { in: jobIds } } : {}),
      },
      orderBy: { id: "asc" },
      take: jobIds?.length ?? 100,
      ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
      select: { id: true, data: true, updatedAt: true },
    });
    if (!jobs.length) break;
    const updates = await Promise.all(jobs.map(async (job) => {
      const data = isRecord(job.data) ? job.data : {};
      if (isRecord(data.autopilotPlan)) return 0;
      const plan = createProductionAutopilotPlan(job.data);
      const updated = await prisma.productionJob.updateMany({
        where: { id: job.id, workspaceId, updatedAt: job.updatedAt },
        data: { data: withProductionAutopilotPlan(job.data, plan) },
      });
      return updated.count;
    }));
    processed += updates.reduce((total, count) => total + count, 0);
    if (jobIds?.length) break;
    cursorId = jobs[jobs.length - 1].id;
  }
  return processed;
}

export function withProductionAutopilotPlan(
  value: unknown,
  plan: ProductionAutopilotPlan,
): Prisma.InputJsonObject {
  return {
    ...(isRecord(value) ? value : {}),
    autopilotPlan: plan,
  } as Prisma.InputJsonObject;
}

export function readProductionAutopilotPlan(value: unknown): ProductionAutopilotPlan | null {
  if (!isRecord(value) || value.version !== 1 ||
    typeof value.createdAt !== "string" ||
    (value.status !== "NEEDS_INPUT" && value.status !== "READY_FOR_REVIEW" && value.status !== "COMMITTED") ||
    (value.committedAt !== undefined && value.committedAt !== null && typeof value.committedAt !== "string") ||
    !Array.isArray(value.paperGrades) || !value.paperGrades.every((grade) => typeof grade === "string") ||
    !Array.isArray(value.route) || !value.route.every((operation) => typeof operation === "string") ||
    !Array.isArray(value.blockers) || !value.blockers.every((blocker) => typeof blocker === "string") ||
    !Array.isArray(value.steps)) return null;
  const steps = value.steps.filter((step): step is Record<string, unknown> => isRecord(step));
  if (steps.length !== value.steps.length || steps.some((step) =>
    typeof step.stage !== "string" || typeof step.details !== "string" ||
    !["RECEIVED", "NEEDS_INPUT", "NEEDS_REVIEW", "BLOCKED", "ROUTED"].includes(String(step.status)),
  )) return null;
  return {
    ...value,
    committedAt: typeof value.committedAt === "string" ? value.committedAt : null,
    steps: steps as unknown as ProductionAutopilotStep[],
  } as unknown as ProductionAutopilotPlan;
}

