import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { requireVerifiedUser } from "@/lib/account";
import {
  getProductionRoleCapabilities,
  hasAccessPermission,
  isSuperAdminUser,
} from "@/lib/access-control";
import { hasCompanyPlanAccess, hasPremiumAccess } from "@/lib/billing";
import { getEffectiveBillingSource } from "@/lib/company-billing";
import { createKeylineCatalog } from "@/lib/keyline-catalog";
import { respondToCompanyInvitation } from "@/app/company/actions";
import AccountContent from "@/app/account/account-content";
import CompanyContent from "@/app/company/company-content";
import CompanyTeamAccessContent from "@/app/company/company-team-access";
import { AccessControlContent } from "@/app/admin/access-control/page";
import { normalizeEmail } from "@/lib/email-otp";
import {
  isProductionOperation,
  isProductionOperationStatus,
  productionOrderQuantity,
  isProductionQualityCheck,
  isProductionQualityInspectionResult,
  isProductionQualityInspectionType,
  isProductionNonconformanceDisposition,
  isProductionNonconformanceSeverity,
  isProductionNonconformanceStatus,
  isProductionWorkflowStage,
  hasProductionRole,
  canViewProductionDispatch,
  canViewProductionPlanning,
  productionJobItemId,
  PRODUCTION_WORKFLOW_STAGES,
  isRecord,
} from "@/lib/production-data";
import { prisma } from "@/lib/prisma";
import { isProductionAdmin } from "@/lib/production-access";
import { readProductionAutopilotPlan } from "@/lib/production-autopilot";
import {
  machineViewerPinCookieName,
  normalizeProductionMachineSlug,
} from "@/lib/production-machine-viewer-shared";
import { isValidMachineViewerSessionToken } from "@/lib/production-machine-viewer-security";
import {
  DEFAULT_WAREHOUSE_BUNDLES_PER_PALLET,
  DEFAULT_WAREHOUSE_UNITS_PER_BUNDLE,
} from "@/lib/production-warehouse-data";
import { Prisma } from "@prisma/client";
import { isProductionCreditNoteType } from "@/lib/production-invoice-data";
import ProductionDashboard, {
  MachineViewerPinGate,
  type ProductionDashboardJob,
  type ProductionDashboardWorkspace,
  type ProductionDashboardMaterial,
  type ProductionDashboardNonconformance,
  type ProductionDashboardPaperReel,
  type ProductionDashboardQuote,
  type ProductionDashboardReelMovement,
  type ProductionDashboardQualityMetrics,
  type ProductionDashboardQualityInspection,
  type ProductionDashboardPurchaseOrder,
  type ProductionDashboardRun,
  type ProductionDashboardSchedule,
  type ProductionDashboardStockMovement,
  type ProductionDashboardSupplier,
  type ProductionDashboardWarehousePallet,
  type ProductionDashboardDispatch,
  type ProductionDashboardInvoice,
  type ProductionDashboardTooling,
  type ProductionDashboardCustomer,
  type ProductionDashboardMachine,
  type ProductionDashboardMaintenancePlan,
  type ProductionDashboardMaintenanceTicket,
  type ProductionDashboardStationRunTotal,
  type ProductionDashboardStationStoppage,
  type ProductionDashboardEmployee,
  type ProductionDashboardShift,
  type ProductionDashboardLeaveRequest,
  type ProductionDashboardSafetyTraining,
  type ProductionDashboardSafetyIncident,
} from "./production-dashboard";

type CompanyDashboardInvitation = {
  id: string;
  companyName: string;
  role: string;
  expiresAt: string;
};

function CompanyInvitationsPanel({
  invitations,
  notice,
}: {
  invitations: CompanyDashboardInvitation[];
  notice: string;
}) {
  if (!invitations.length && notice !== "declined") {
    return null;
  }

  return (
    <section
      aria-label={invitations.length ? undefined : "Company invitation status"}
      aria-labelledby={invitations.length ? "company-invitations-heading" : undefined}
      className="production-panel production-company-invitations"
    >
      {notice === "declined" && (
        <p className="account-notice" role="status">Company invitation declined.</p>
      )}
      {invitations.length > 0 && (
        <>
          <div className="production-panel-heading">
            <div>
              <span className="production-panel-kicker">COMPANY ACCESS</span>
              <h2 id="company-invitations-heading">Invitations</h2>
            </div>
          </div>
          <div className="production-company-invitation-list">
            {invitations.map((invitation) => (
              <article className="production-company-invitation" key={invitation.id}>
                <div>
                  <strong>{invitation.companyName}</strong>
                  <span>Invited as {invitation.role.toLowerCase()} · Expires {new Date(invitation.expiresAt).toLocaleDateString("en-KE")}</span>
                </div>
                <div className="production-company-invitation-actions">
                  <form action={respondToCompanyInvitation}>
                    <input name="invitationId" type="hidden" value={invitation.id} />
                    <input name="decision" type="hidden" value="accept" />
                    <button className="production-primary-button" type="submit">Accept</button>
                  </form>
                  <form action={respondToCompanyInvitation}>
                    <input name="invitationId" type="hidden" value={invitation.id} />
                    <input name="decision" type="hidden" value="decline" />
                    <button className="production-table-action production-invitation-decline" type="submit">Decline</button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function textValue(data: unknown, key: string): string {
  if (!isRecord(data) || typeof data[key] !== "string") return "";
  return data[key];
}

function quantityValue(data: unknown): number | null {
  return productionOrderQuantity(data);
}

function cartonSpecValue(data: unknown): string {
  return ["topLiner", "medium", "bottomLiner"]
    .map((key) => textValue(data, key).trim())
    .filter(Boolean)
    .join("/");
}

function sizeValue(data: unknown): string {
  const dimensions = ["length", "width", "height"].map((key) => textValue(data, key).trim());
  if (dimensions.every((dimension) => !dimension)) return "";
  const unit = textValue(data, "unit") === "in" ? "in" : "mm";
  return `${dimensions.map((dimension) => dimension || "—").join(" × ")} ${unit}`;
}

const dashboardJobSelection = {
  id: true,
  workspaceId: true,
  data: true,
  updatedAt: true,
  flag: {
    select: {
      reason: true,
      resolvedAt: true,
    },
  },
  _count: { select: { attachments: true } },
} as const;

function isProductionInvoiceStatus(
  value: string,
): value is ProductionDashboardInvoice["status"] {
  return value === "OPEN" ||
    value === "PARTIALLY_PAID" ||
    value === "PAID" ||
    value === "CREDITED";
}

type ProductionAdminPageProps = {
  searchParams: Promise<{
    view?: string | string[];
    machine?: string | string[];
    billing?: string | string[];
    marketing?: string | string[];
    updated?: string | string[];
    invited?: string | string[];
    inviteNotice?: string | string[];
    membershipRevoked?: string | string[];
    memberTitleUpdated?: string | string[];
    companyInvitation?: string | string[];
    hrSettingsUpdated?: string | string[];
    productionSettingsUpdated?: string | string[];
    taxPinRequired?: string | string[];
    deliverySetupUpdated?: string | string[];
  }>;
};

export default function ProductionAdminPage({
  searchParams,
}: ProductionAdminPageProps) {
  return (
    <Suspense
      fallback={
        <main className="grid h-dvh place-items-center bg-slate-950 text-slate-100">
          Loading production dashboard…
        </main>
      }
    >
      <AuthenticatedProductionAdminPage searchParams={searchParams} />
    </Suspense>
  );
}

async function AuthenticatedProductionAdminPage({
  searchParams,
}: ProductionAdminPageProps) {
  await connection();
  const [user, params] = await Promise.all([
    requireVerifiedUser(),
    searchParams,
  ]);
  const companyPlanActive = user.companyMembership
    ? hasCompanyPlanAccess(user.companyMembership.company)
    : false;
  const isCompanyOwner = user.companyMembership?.role === "OWNER";
  const openAccountOnLoad = params.view === "account";
  const openCompanyOnLoad = params.view === "company" && isCompanyOwner;
  const openAccessControlOnLoad = params.view === "access-control";
  const stationMachineName = typeof params.machine === "string" ? params.machine : "";
  const openStationsOnLoad = params.view === "stations" || Boolean(stationMachineName);
  const [isAdmin, productionRoles, canManagePayroll, invitationRows] = await Promise.all([
    isSuperAdminUser(user.id),
    getProductionRoleCapabilities(user.id),
    hasAccessPermission(user.id, "production.payroll.manage"),
    !user.companyMembership && user.email
      ? prisma.companyInvitation.findMany({
          where: {
            email: normalizeEmail(user.email),
            acceptedAt: null,
            declinedAt: null,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            role: true,
            expiresAt: true,
            company: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
  ]);
  const companyInvitationNotice =
    typeof params.companyInvitation === "string"
      ? params.companyInvitation
      : "";
  const companyInvitationsContent = (
    <CompanyInvitationsPanel
      invitations={invitationRows.map((invitation) => ({
        id: invitation.id,
        companyName: invitation.company.name,
        role: invitation.role,
        expiresAt: invitation.expiresAt.toISOString(),
      }))}
      notice={companyInvitationNotice}
    />
  );
  const canManageMachineViewerPins = isProductionAdmin({
    email: user.email,
    isSuperAdmin: isAdmin,
  });
  if (user.companyMembership && !isAdmin && !companyPlanActive) {
    if (params.view === "account") {
      return (
        <AccountContent
          searchParams={Promise.resolve({
            billing: params.billing,
            marketing: params.marketing,
          })}
        />
      );
    }
    redirect("/production/admin?view=account");
  }
  if (params.view === "access-control" && !isAdmin && !isCompanyOwner) {
    redirect("/production/admin");
  }
  if (params.view === "access-control" && isCompanyOwner && !isAdmin) {
    redirect("/production/admin?view=company");
  }
  if (params.view === "company" && !isCompanyOwner) {
    redirect("/production/admin?view=account");
  }
  if (
    !user.companyMembership &&
    params.view !== "account" &&
    !(isAdmin && params.view === "access-control")
  ) {
    redirect("/production/admin?view=account");
  }
  if (
    !isAdmin &&
    !productionRoles.length &&
    !canManagePayroll &&
    !(isCompanyOwner && params.view === "access-control") &&
    params.view !== "account"
  ) redirect("/app");
  const role = productionRoles.join("|");
  let machineViewerPinVerified = false;
  if (stationMachineName) {
    if (!isAdmin && !canViewProductionPlanning(role)) notFound();
    const workspaceId = user.companyMembership?.company.id;
    if (!workspaceId) notFound();
    const machineRowsForViewer = await prisma.productionMachine.findMany({
      where: { workspaceId },
      take: 300,
      select: {
        id: true,
        workspaceId: true,
        machineNo: true,
        name: true,
        viewerPinHash: true,
      },
    });
    const machineSlug = normalizeProductionMachineSlug(stationMachineName);
    const machine = machineRowsForViewer.find((entry) =>
      normalizeProductionMachineSlug(entry.name) === machineSlug ||
      normalizeProductionMachineSlug(entry.machineNo) === machineSlug,
    );
    if (!machine) {
      return (
        <main className="auth-page production-station-error-page">
          <section className="auth-content">
            <section
              aria-labelledby="production-station-error-title"
              className="auth-card production-station-error-card"
            >
              <div className="auth-card-top">
                <div className="eyebrow"><span /> MACHINE STATION</div>
                <h1 id="production-station-error-title">Machine station not found</h1>
                <p>
                  No machine station matches <strong>{stationMachineName}</strong> in your
                  workspace. Check the URL or ask an administrator to confirm the station is
                  registered.
                </p>
              </div>
            </section>
          </section>
        </main>
      );
    }
    const pinSession = (await cookies()).get(machineViewerPinCookieName(machine.id))?.value;
    machineViewerPinVerified = isValidMachineViewerSessionToken(
      pinSession,
      machine.id,
      user.id,
      machine.viewerPinHash,
    );
    if (!machineViewerPinVerified) {
      return (
        <MachineViewerPinGate
          machineId={machine.id}
          machineName={machine.name}
          machineNo={machine.machineNo}
          workspaceId={machine.workspaceId}
        />
      );
    }
  }
  const companies = user.companyMembership
    ? await prisma.company.findMany({
        where: { id: user.companyMembership.company.id },
        select: {
          id: true,
          name: true,
          logoUrl: true,
          employeeNumberNext: true,
          hrDepartments: true,
          hrJobTitles: true,
          hrWorkAreas: true,
        },
      })
    : [];
  const workspaces: ProductionDashboardWorkspace[] = companies.map((company) => ({
    id: company.id,
    name: company.name,
    logoUrl: company.logoUrl?.startsWith(`company/${company.id}/logo`)
      ? "/api/company/logo"
      : company.logoUrl,
    role,
    employeeNumberNext: company.employeeNumberNext,
    hrDepartments: company.hrDepartments,
    hrJobTitles: company.hrJobTitles,
    hrWorkAreas: company.hrWorkAreas,
  }));
  const workspaceNames = new Map(
    workspaces.map((workspace) => [workspace.id, workspace.name]),
  );
  let jobs = workspaces.length
    ? await prisma.productionJob.findMany({
        where: {
          workspaceId: { in: workspaces.map((workspace) => workspace.id) },
        },
        orderBy: { updatedAt: "desc" },
        select: dashboardJobSelection,
      })
    : [];
  if (jobs.length) {
    const jobItemIds = [...new Set(
      jobs
        .map((job) => productionJobItemId(job.data))
        .filter((itemId): itemId is string => itemId !== null),
    )];
    const artworkRows = await prisma.productionAttachment.findMany({
      where: {
        OR: [
          { jobId: { in: jobs.map((job) => job.id) } },
          { itemId: { in: jobItemIds } },
        ],
      },
      select: { jobId: true, itemId: true },
    });
    const directArtworkJobIds = new Set(
      artworkRows.map((attachment) => attachment.jobId),
    );
    const itemArtworkIds = new Set(
      artworkRows
        .map((attachment) => attachment.itemId)
        .filter((itemId): itemId is string => Boolean(itemId)),
    );
    const backfillUpdates: Array<Promise<unknown>> = [];
    jobs = jobs.map((job) => {
      const itemId = productionJobItemId(job.data);
      const hasArtwork = directArtworkJobIds.has(job.id) ||
        (itemId !== null && itemArtworkIds.has(itemId));
      if (!hasArtwork || !isRecord(job.data)) return job;

      const printing = typeof job.data.printing === "string"
        ? job.data.printing.trim().toLowerCase()
        : "";
      const isPlain = printing === "plain" ||
        printing === "no" ||
        printing === "none" ||
        printing === "unprinted";
      if (!isPlain) return job;

      const updatedData = {
        ...job.data,
        printing: "Printed",
      } as Prisma.JsonObject;
      backfillUpdates.push(prisma.productionJob.update({
        where: { id: job.id },
        data: { data: updatedData },
        select: { id: true },
      }));
      return { ...job, data: updatedData };
    });
    await Promise.all(backfillUpdates);
  }
  const crossWorkspaceJobRows: typeof jobs = [];
  const artworkItemIds = [...new Set(
    [...jobs, ...crossWorkspaceJobRows]
      .map((job) => productionJobItemId(job.data))
      .filter((itemId): itemId is string => itemId !== null),
  )];
  const productArtworkSummaries = artworkItemIds.length
    ? await prisma.productionAttachment.groupBy({
        by: ["itemId"],
        where: { itemId: { in: artworkItemIds } },
        _count: { _all: true },
        _max: { version: true },
      })
    : [];
  const productArtworkByItemId = new Map<
    string,
    { count: number; latestVersion: number | null }
  >();
  for (const entry of productArtworkSummaries) {
    if (entry.itemId) {
      productArtworkByItemId.set(entry.itemId, {
        count: entry._count._all,
        latestVersion: entry._max.version,
      });
    }
  }
  const toDashboardJob = (job: (typeof jobs)[number]): ProductionDashboardJob => {
    const rawStage = textValue(job.data, "workflowStage");
    const itemId = productionJobItemId(job.data);
    const productArtwork = itemId ? productArtworkByItemId.get(itemId) : undefined;
    const productArtworkCount = productArtwork?.count ?? 0;
    const rawPrinting = textValue(job.data, "printing").trim().toLowerCase();
    const plainArtwork = rawPrinting === "plain" ||
      rawPrinting === "no" ||
      rawPrinting === "none" ||
      rawPrinting === "unprinted";
    return {
      id: job.id,
      workspaceId: job.workspaceId,
      workspaceName: workspaceNames.get(job.workspaceId) ?? "Production workspace",
      itemId,
      productArtwork: productArtworkCount > 0,
      plainArtwork,
      latestArtworkVersion: productArtwork?.latestVersion ??
        (job._count.attachments > 0 ? 1 : null),
      jobNo: textValue(job.data, "jobNo"),
      jobName: textValue(job.data, "jobName"),
      customer: textValue(job.data, "customer"),
      cartonSpec: cartonSpecValue(job.data),
      size: sizeValue(job.data),
      flag: job.flag && !job.flag.resolvedAt ? { reason: job.flag.reason } : null,
      deliveryDate: textValue(job.data, "deliveryDate"),
      priority: textValue(job.data, "priority"),
      orderQty: quantityValue(job.data),
      workflowStage: isProductionWorkflowStage(rawStage)
        ? rawStage
        : "Origination",
      autopilotPlan: isRecord(job.data)
        ? readProductionAutopilotPlan(job.data.autopilotPlan)
        : null,
      artworkCount: productArtworkCount || job._count.attachments,
      updatedAt: job.updatedAt.toISOString(),
    };
  };
  const dashboardJobs: ProductionDashboardJob[] = jobs.map(toDashboardJob);
  const productionWorkspaceIds = workspaces
    .filter((workspace) => hasProductionRole(workspace.role, "PRODUCTION"))
    .map((workspace) => workspace.id);
  const planningWorkspaceIds = workspaces
    .filter((workspace) => canViewProductionPlanning(workspace.role))
    .map((workspace) => workspace.id);
  const dispatchWorkspaceIds = workspaces
    .filter((workspace) => canViewProductionDispatch(workspace.role))
    .map((workspace) => workspace.id);
  const operationWorkspaceIds = [...new Set([
    ...productionWorkspaceIds,
    ...planningWorkspaceIds,
    ...dispatchWorkspaceIds,
  ])];
  const machineWorkspaceIds = [...new Set([
    ...productionWorkspaceIds,
    ...planningWorkspaceIds,
  ])];
  const customerWorkspaceIds = isAdmin
    ? workspaces.map((workspace) => workspace.id)
    : workspaces
      .filter((workspace) =>
        hasProductionRole(workspace.role, "PRODUCTION") ||
        hasProductionRole(workspace.role, "ORDER_BOOKER"),
      )
      .map((workspace) => workspace.id);
  const operationSchedules = operationWorkspaceIds.length
    ? await prisma.productionOperationSchedule.findMany({
        where: { workspaceId: { in: operationWorkspaceIds } },
        orderBy: { scheduledStartAt: "asc" },
        select: {
          id: true,
          workspaceId: true,
          jobId: true,
          operation: true,
          machineId: true,
          workCenter: true,
          machine: { select: { machineNo: true, name: true } },
          scheduledStartAt: true,
          scheduledEndAt: true,
          plannedQty: true,
          status: true,
          notes: true,
          operationPauses: {
            where: { endedAt: null },
            orderBy: { startedAt: "desc" },
            take: 1,
            select: { reason: true, details: true, startedAt: true },
          },
        },
      })
    : [];
  const [operationRunTotals, operationRunRows] = operationWorkspaceIds.length
    ? await Promise.all([
        prisma.productionOperationRun.groupBy({
          by: ["scheduleId"],
          where: { workspaceId: { in: operationWorkspaceIds } },
          _sum: { goodQty: true, rejectedQty: true },
          _count: { _all: true },
        }),
        prisma.productionOperationRun.findMany({
          where: { workspaceId: { in: productionWorkspaceIds } },
          orderBy: { recordedAt: "desc" },
          take: 100,
          select: {
            id: true,
            workspaceId: true,
            scheduleId: true,
            goodQty: true,
            rejectedQty: true,
            notes: true,
            recordedAt: true,
            createdBy: { select: { name: true } },
            schedule: {
              select: {
                operation: true,
                machine: { select: { machineNo: true, name: true } },
                workCenter: true,
                job: { select: { data: true } },
              },
            },
          },
        }),
      ])
    : [[], []];
  const operationRunTotalsByScheduleId = new Map(
    operationRunTotals.map((total) => [total.scheduleId, total]),
  );
  const jobsById = new Map(dashboardJobs.map((job) => [job.id, job]));
  const dashboardSchedules: ProductionDashboardSchedule[] = operationSchedules.map((schedule) => {
    const job = jobsById.get(schedule.jobId);
    if (!job) {
      throw new Error(`Production operation schedule ${schedule.id} references an unavailable job.`);
    }
    if (!isProductionOperation(schedule.operation) || !isProductionOperationStatus(schedule.status)) {
      throw new Error(`Production operation schedule ${schedule.id} has invalid operation data.`);
    }
    return {
      ...schedule,
      workspaceName: workspaceNames.get(schedule.workspaceId) ?? "Production workspace",
      jobNo: job.jobNo,
      jobName: job.jobName,
      customer: job.customer,
      machineLabel: schedule.machine
        ? `${schedule.machine.machineNo} — ${schedule.machine.name}`
        : schedule.workCenter,
      scheduledStartAt: schedule.scheduledStartAt.toISOString(),
      scheduledEndAt: schedule.scheduledEndAt.toISOString(),
      operation: schedule.operation,
      status: schedule.status,
      activePause: schedule.operationPauses[0]
        ? {
            reason: schedule.operationPauses[0].reason,
            details: schedule.operationPauses[0].details,
            startedAt: schedule.operationPauses[0].startedAt.toISOString(),
          }
        : null,
      actualGoodQty: operationRunTotalsByScheduleId.get(schedule.id)?._sum.goodQty ?? 0,
      actualRejectedQty: operationRunTotalsByScheduleId.get(schedule.id)?._sum.rejectedQty ?? 0,
      runCount: operationRunTotalsByScheduleId.get(schedule.id)?._count._all ?? 0,
    };
  });
  const scheduledWorkflowStages = new Map<string, ProductionDashboardJob["workflowStage"]>();
  for (const schedule of dashboardSchedules) {
    let targetStage: ProductionDashboardJob["workflowStage"] | null = null;
    if (schedule.operation === "Corrugating") targetStage = "Board Production";
    if (schedule.operation === "Printing") {
      targetStage = schedule.status === "COMPLETED" ? "Dispatch" : "Printing";
    }
    if (!targetStage) continue;
    const job = jobsById.get(schedule.jobId);
    if (!job || job.flag) continue;
    const currentStage = scheduledWorkflowStages.get(job.id) ?? job.workflowStage;
    if (
      PRODUCTION_WORKFLOW_STAGES.indexOf(targetStage) >
      PRODUCTION_WORKFLOW_STAGES.indexOf(currentStage)
    ) {
      scheduledWorkflowStages.set(job.id, targetStage);
    }
  }
  const dashboardJobsWithScheduledStages = dashboardJobs.map((job) => {
    const workflowStage = scheduledWorkflowStages.get(job.id);
    return workflowStage ? { ...job, workflowStage } : job;
  });
  const originationQueueJobs = [
    ...dashboardJobsWithScheduledStages,
    ...crossWorkspaceJobRows.map(toDashboardJob),
  ]
    .filter((job, index, jobs) => jobs.findIndex((candidate) => candidate.id === job.id) === index)
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
  const dashboardOperationRuns: ProductionDashboardRun[] = operationRunRows.map((run) => {
    if (!isProductionOperation(run.schedule.operation)) {
      throw new Error(`Production operation run ${run.id} references an invalid operation.`);
    }
    return {
      id: run.id,
      workspaceId: run.workspaceId,
      scheduleId: run.scheduleId,
      operation: run.schedule.operation,
      jobNo: textValue(run.schedule.job.data, "jobNo"),
      machineLabel: run.schedule.machine
        ? `${run.schedule.machine.machineNo} — ${run.schedule.machine.name}`
        : run.schedule.workCenter,
      goodQty: run.goodQty,
      rejectedQty: run.rejectedQty,
      notes: run.notes,
      recordedAt: run.recordedAt.toISOString(),
      recordedByName: run.createdBy?.name || "Production user",
    };
  });
  const [
    qualityInspectionRows,
    nonconformanceRows,
    qualityInspectionStats,
    nonconformanceStats,
  ] = productionWorkspaceIds.length
    ? await Promise.all([
        prisma.productionQualityInspection.findMany({
          where: { workspaceId: { in: productionWorkspaceIds } },
          orderBy: { inspectedAt: "desc" },
          take: 200,
          select: {
            id: true,
            workspaceId: true,
            inspectionNo: true,
            jobId: true,
            scheduleId: true,
            inspectionType: true,
            sampleQty: true,
            rejectedQty: true,
            result: true,
            checks: true,
            notes: true,
            inspectedAt: true,
            job: { select: { data: true } },
            schedule: { select: { operation: true } },
            createdBy: { select: { name: true } },
          },
        }),
        prisma.productionNonconformance.findMany({
          where: { workspaceId: { in: productionWorkspaceIds } },
          orderBy: [{ status: "desc" }, { createdAt: "desc" }],
          take: 200,
          select: {
            id: true,
            workspaceId: true,
            ncrNo: true,
            job: { select: { data: true } },
            inspection: { select: { inspectionNo: true } },
            description: true,
            severity: true,
            affectedQty: true,
            disposition: true,
            status: true,
            rootCause: true,
            correctiveAction: true,
            resolutionNotes: true,
            createdAt: true,
            updatedAt: true,
            closedAt: true,
            createdBy: { select: { name: true } },
            updatedBy: { select: { name: true } },
            resolvedBy: { select: { name: true } },
          },
        }),
        prisma.productionQualityInspection.groupBy({
          by: ["workspaceId", "result"],
          where: { workspaceId: { in: productionWorkspaceIds } },
          _count: { _all: true },
          _sum: { sampleQty: true, rejectedQty: true },
        }),
        prisma.productionNonconformance.groupBy({
          by: ["workspaceId", "status"],
          where: { workspaceId: { in: productionWorkspaceIds } },
          _count: { _all: true },
        }),
      ])
    : [[], [], [], []];
  const dashboardQualityInspections: ProductionDashboardQualityInspection[] =
    qualityInspectionRows.map((inspection) => {
      const operation = inspection.schedule?.operation ?? null;
      if (
        !isProductionQualityInspectionType(inspection.inspectionType) ||
        !isProductionQualityInspectionResult(inspection.result) ||
        !Array.isArray(inspection.checks) ||
        !inspection.checks.every(isProductionQualityCheck)
      ) {
        throw new Error(`Quality inspection ${inspection.id} contains invalid inspection data.`);
      }
      if (operation !== null && !isProductionOperation(operation)) {
        throw new Error(`Quality inspection ${inspection.id} references an invalid operation.`);
      }
      const job = jobsById.get(inspection.jobId);
      if (!job) {
        throw new Error(`Quality inspection ${inspection.id} references an unavailable job.`);
      }
      return {
        id: inspection.id,
        workspaceId: inspection.workspaceId,
        inspectionNo: inspection.inspectionNo,
        jobId: inspection.jobId,
        jobNo: job.jobNo,
        jobName: job.jobName,
        scheduleId: inspection.scheduleId,
        operation,
        inspectionType: inspection.inspectionType,
        sampleQty: inspection.sampleQty,
        rejectedQty: inspection.rejectedQty,
        result: inspection.result,
        checks: inspection.checks,
        notes: inspection.notes,
        inspectedAt: inspection.inspectedAt.toISOString(),
        inspectorName: inspection.createdBy?.name || "Production user",
      };
    });
  const dashboardNonconformances: ProductionDashboardNonconformance[] =
    nonconformanceRows.map((nonconformance) => {
      if (
        !isProductionNonconformanceSeverity(nonconformance.severity) ||
        !isProductionNonconformanceDisposition(nonconformance.disposition) ||
        !isProductionNonconformanceStatus(nonconformance.status)
      ) {
        throw new Error(`Nonconformance ${nonconformance.id} contains invalid workflow data.`);
      }
      const jobNo = textValue(nonconformance.job.data, "jobNo");
      const jobName = textValue(nonconformance.job.data, "jobName");
      return {
        id: nonconformance.id,
        workspaceId: nonconformance.workspaceId,
        ncrNo: nonconformance.ncrNo,
        jobNo,
        jobName,
        inspectionNo: nonconformance.inspection?.inspectionNo ?? null,
        description: nonconformance.description,
        severity: nonconformance.severity,
        affectedQty: nonconformance.affectedQty,
        disposition: nonconformance.disposition,
        status: nonconformance.status,
        rootCause: nonconformance.rootCause,
        correctiveAction: nonconformance.correctiveAction,
        resolutionNotes: nonconformance.resolutionNotes,
        createdAt: nonconformance.createdAt.toISOString(),
        updatedAt: nonconformance.updatedAt.toISOString(),
        closedAt: nonconformance.closedAt?.toISOString() ?? null,
        createdByName: nonconformance.createdBy?.name || "Production user",
        updatedByName: nonconformance.updatedBy?.name || "Production user",
        resolvedByName: nonconformance.resolvedBy?.name || "Production user",
      };
    });
  const dashboardQualityMetrics: ProductionDashboardQualityMetrics[] =
    productionWorkspaceIds.map((workspaceId) => {
      const inspections = qualityInspectionStats.filter(
        (stat) => stat.workspaceId === workspaceId,
      );
      const ncrs = nonconformanceStats.filter(
        (stat) => stat.workspaceId === workspaceId,
      );
      return {
        workspaceId,
        inspections: inspections.reduce((total, stat) => total + stat._count._all, 0),
        passed: inspections.find((stat) => stat.result === "PASS")?._count._all ?? 0,
        failed: inspections.find((stat) => stat.result === "FAIL")?._count._all ?? 0,
        sampledUnits: inspections.reduce((total, stat) => total + (stat._sum.sampleQty ?? 0), 0),
        rejectedUnits: inspections.reduce((total, stat) => total + (stat._sum.rejectedQty ?? 0), 0),
        openNcrs: ncrs
          .filter((stat) => stat.status !== "CLOSED")
          .reduce((total, stat) => total + stat._count._all, 0),
        totalNcrs: ncrs.reduce((total, stat) => total + stat._count._all, 0),
      };
    });
  const [materialRows, supplierRows, purchaseOrderRows, stockMovementRows, stockBalances] =
    await Promise.all([
      prisma.productionMaterial.findMany({
        where: { workspaceId: { in: productionWorkspaceIds } },
        orderBy: [{ active: "desc" }, { name: "asc" }],
        select: {
          id: true,
          workspaceId: true,
          code: true,
          name: true,
          category: true,
          unit: true,
          reorderPoint: true,
          active: true,
        },
      }),
      prisma.productionSupplier.findMany({
        where: { workspaceId: { in: productionWorkspaceIds } },
        orderBy: [{ active: "desc" }, { name: "asc" }],
        select: {
          id: true,
          workspaceId: true,
          code: true,
          name: true,
          contactPerson: true,
          phone: true,
          email: true,
          address: true,
          active: true,
        },
      }),
      prisma.productionPurchaseOrder.findMany({
        where: { workspaceId: { in: productionWorkspaceIds } },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: {
          id: true,
          workspaceId: true,
          orderNo: true,
          status: true,
          expectedAt: true,
          deliveryTerms: true,
          notes: true,
          createdAt: true,
          createdBy: { select: { name: true, email: true } },
          supplier: { select: { id: true, code: true, name: true, email: true } },
          lines: {
            orderBy: { material: { name: "asc" } },
            select: {
              id: true,
              orderedQty: true,
              receivedQty: true,
              material: { select: { id: true, code: true, name: true, unit: true } },
            },
          },
        },
      }),
      prisma.productionStockMovement.findMany({
        where: { workspaceId: { in: productionWorkspaceIds } },
        orderBy: { createdAt: "desc" },
        take: 250,
        select: {
          id: true,
          workspaceId: true,
          type: true,
          quantity: true,
          reference: true,
          notes: true,
          createdAt: true,
          material: { select: { id: true, code: true, name: true, unit: true } },
          jobId: true,
          job: { select: { data: true } },
        },
      }),
      prisma.productionStockMovement.groupBy({
        by: ["workspaceId", "materialId"],
        where: { workspaceId: { in: productionWorkspaceIds } },
        _sum: { quantity: true },
      }),
    ]);
  const balanceByMaterial = new Map(
    stockBalances.map((balance) => [
      `${balance.workspaceId}:${balance.materialId}`,
      balance._sum.quantity?.toString() ?? "0",
    ]),
  );
  const dashboardMaterials: ProductionDashboardMaterial[] = materialRows.map((material) => ({
    ...material,
    reorderPoint: material.reorderPoint.toString(),
    onHand: balanceByMaterial.get(`${material.workspaceId}:${material.id}`) ?? "0",
  }));
  const dashboardSuppliers: ProductionDashboardSupplier[] = supplierRows;
  const dashboardPurchaseOrders: ProductionDashboardPurchaseOrder[] =
    purchaseOrderRows.map(({ createdBy, ...order }) => ({
      ...order,
      createdByName: createdBy?.name?.trim() || createdBy?.email || "Production user",
      expectedAt: order.expectedAt?.toISOString() ?? null,
      createdAt: order.createdAt.toISOString(),
      lines: order.lines.map((line) => ({
        ...line,
        orderedQty: line.orderedQty.toString(),
        receivedQty: line.receivedQty.toString(),
      })),
    }));
  const dashboardStockMovements: ProductionDashboardStockMovement[] = stockMovementRows.map((movement) => ({
    ...movement,
    quantity: movement.quantity.toString(),
    createdAt: movement.createdAt.toISOString(),
    jobNo: movement.job ? textValue(movement.job.data, "jobNo") : "",
  }));
  const [paperReelRows, reelMovementRows] = productionWorkspaceIds.length
    ? await Promise.all([
        prisma.productionPaperReel.findMany({
          where: { workspaceId: { in: productionWorkspaceIds } },
          orderBy: [{ status: "asc" }, { receivedAt: "desc" }],
          take: 500,
          select: {
            id: true,
            workspaceId: true,
            materialId: true,
            supplierId: true,
            purchaseOrderLineId: true,
            parentReelId: true,
            reelNo: true,
            barcode: true,
            batchNo: true,
            widthMm: true,
            gsm: true,
            receivedWeightKg: true,
            availableWeightKg: true,
            status: true,
            storageLocation: true,
            notes: true,
            receivedAt: true,
            material: { select: { id: true, code: true, name: true } },
            supplier: { select: { id: true, name: true } },
            purchaseOrderLine: {
              select: { purchaseOrder: { select: { orderNo: true } } },
            },
            parentReel: { select: { id: true, reelNo: true } },
          },
        }),
        prisma.productionReelMovement.findMany({
          where: { workspaceId: { in: productionWorkspaceIds } },
          orderBy: { createdAt: "desc" },
          take: 300,
          select: {
            id: true,
            workspaceId: true,
            reelId: true,
            relatedReelId: true,
            jobId: true,
            type: true,
            deltaKg: true,
            notes: true,
            createdAt: true,
            reel: { select: { reelNo: true } },
            relatedReel: { select: { reelNo: true } },
            job: { select: { data: true } },
            createdBy: { select: { name: true } },
          },
        }),
      ])
    : [[], []];
  const dashboardPaperReels: ProductionDashboardPaperReel[] = paperReelRows.map((reel) => ({
    ...reel,
    widthMm: reel.widthMm.toString(),
    gsm: reel.gsm.toString(),
    receivedWeightKg: reel.receivedWeightKg.toString(),
    availableWeightKg: reel.availableWeightKg.toString(),
    receivedAt: reel.receivedAt.toISOString(),
    purchaseOrderNo: reel.purchaseOrderLine?.purchaseOrder.orderNo ?? null,
  }));
  const dashboardReelMovements: ProductionDashboardReelMovement[] = reelMovementRows.map((movement) => ({
    ...movement,
    reelNo: movement.reel.reelNo,
    relatedReelNo: movement.relatedReel?.reelNo ?? null,
    jobNo: movement.job ? textValue(movement.job.data, "jobNo") : "",
    jobName: movement.job ? textValue(movement.job.data, "jobName") : "",
    deltaKg: movement.deltaKg.toString(),
    createdAt: movement.createdAt.toISOString(),
    createdByName: movement.createdBy?.name || "Production user",
  }));
  const [toolingRows, customerRows] = customerWorkspaceIds.length
    ? await Promise.all([
        prisma.productionTooling.findMany({
          where: { workspaceId: { in: productionWorkspaceIds } },
          orderBy: [{ status: "asc" }, { toolNo: "asc" }],
          take: 500,
          select: {
            id: true,
            workspaceId: true,
            toolNo: true,
            name: true,
            category: true,
            ownerType: true,
            customerId: true,
            storageLocation: true,
            status: true,
            usageCount: true,
            wearNotes: true,
            notes: true,
            updatedAt: true,
            customer: { select: { name: true } },
            events: {
              orderBy: { createdAt: "desc" },
              take: 20,
              select: {
                id: true,
                eventType: true,
                description: true,
                createdAt: true,
                jobId: true,
                job: { select: { data: true } },
                createdBy: { select: { name: true } },
              },
            },
          },
        }),
        prisma.productionCustomer.findMany({
          where: { workspaceId: { in: customerWorkspaceIds } },
          orderBy: { name: "asc" },
          take: 500,
          select: {
            id: true,
            workspaceId: true,
            name: true,
            active: true,
            kraPin: true,
            contactPerson: true,
            phone: true,
            email: true,
            address: true,
            vatExempt: true,
          },
        }),
      ])
    : [[], []];
  const dashboardTooling: ProductionDashboardTooling[] = toolingRows.map((tool) => ({
    ...tool,
    customerName: tool.customer?.name ?? null,
    updatedAt: tool.updatedAt.toISOString(),
    events: tool.events.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      description: event.description,
      createdAt: event.createdAt.toISOString(),
      jobId: event.jobId,
      jobNo: event.job ? textValue(event.job.data, "jobNo") : "",
      createdByName: event.createdBy?.name || "Production user",
    })),
  }));
  const dashboardCustomers: ProductionDashboardCustomer[] = customerRows;
  const analysisDayMilliseconds = 24 * 60 * 60 * 1000;
  const analysisCurrentAt = new Date();
  const analysisEndAt = new Date(analysisCurrentAt);
  analysisEndAt.setUTCHours(0, 0, 0, 0);
  analysisEndAt.setUTCDate(analysisEndAt.getUTCDate() + 1);
  const analysisStartAt = new Date(analysisEndAt.getTime() - 90 * analysisDayMilliseconds);
  const dashboardStationAnalysisDays = Array.from({ length: 90 }, (_, index) =>
    new Date(analysisStartAt.getTime() + index * analysisDayMilliseconds)
      .toISOString()
      .slice(0, 10),
  );
  const [
    machineRows,
    maintenancePlanRows,
    maintenanceTicketRows,
    stationStoppageRows,
    stationPauseRows,
    stationRunRows,
  ] =
    machineWorkspaceIds.length
      ? await Promise.all([
          prisma.productionMachine.findMany({
            where: { workspaceId: { in: machineWorkspaceIds } },
            orderBy: [{ status: "asc" }, { machineNo: "asc" }],
            take: 300,
            select: {
              id: true,
              workspaceId: true,
              machineNo: true,
              name: true,
              machineType: true,
              workCenter: true,
              location: true,
              status: true,
            },
          }),
          prisma.productionMaintenancePlan.findMany({
            where: { workspaceId: { in: productionWorkspaceIds } },
            orderBy: [{ active: "desc" }, { nextDueAt: "asc" }],
            take: 500,
            select: {
              id: true,
              workspaceId: true,
              machineId: true,
              taskName: true,
              intervalDays: true,
              nextDueAt: true,
              lastCompletedAt: true,
              instructions: true,
              active: true,
              machine: { select: { machineNo: true, name: true } },
            },
          }),
          prisma.productionMaintenanceTicket.findMany({
            where: { workspaceId: { in: productionWorkspaceIds } },
            orderBy: [{ status: "asc" }, { openedAt: "desc" }],
            take: 500,
            select: {
              id: true,
              workspaceId: true,
              machineId: true,
              planId: true,
              jobId: true,
              operationScheduleId: true,
              ticketNo: true,
              ticketType: true,
              priority: true,
              status: true,
              description: true,
              resolution: true,
              downtimeMinutes: true,
              openedAt: true,
              closedAt: true,
              machine: { select: { machineNo: true, name: true } },
              plan: { select: { taskName: true } },
              job: { select: { data: true } },
              operationSchedule: { select: { operation: true } },
              createdBy: { select: { name: true } },
              closedBy: { select: { name: true } },
              parts: {
                orderBy: { issuedAt: "desc" },
                select: {
                  id: true,
                  quantity: true,
                  issuedAt: true,
                  material: { select: { id: true, code: true, name: true, unit: true } },
                  issuedBy: { select: { name: true } },
                },
              },
            },
          }),
          prisma.productionMaintenanceTicket.findMany({
            where: {
              workspaceId: { in: machineWorkspaceIds },
              operationPauseId: null,
              openedAt: { gte: analysisStartAt, lt: analysisEndAt },
            },
            orderBy: { openedAt: "desc" },
            select: {
              id: true,
              machineId: true,
              ticketNo: true,
              ticketType: true,
              downtimeMinutes: true,
              openedAt: true,
            },
          }),
          prisma.productionOperationPause.findMany({
            where: {
              workspaceId: { in: machineWorkspaceIds },
              startedAt: { gte: analysisStartAt, lt: analysisEndAt },
            },
            orderBy: { startedAt: "desc" },
            select: {
              id: true,
              machineId: true,
              reason: true,
              startedAt: true,
              endedAt: true,
              durationSeconds: true,
            },
          }),
          prisma.productionOperationRun.groupBy({
            by: ["scheduleId"],
            where: {
              workspaceId: { in: machineWorkspaceIds },
              recordedAt: { gte: analysisStartAt, lt: analysisEndAt },
            },
            _sum: { goodQty: true, rejectedQty: true },
          }),
        ])
      : [[], [], [], [], [], []];
  const dashboardMachines: ProductionDashboardMachine[] = machineRows;
  const dashboardMaintenancePlans: ProductionDashboardMaintenancePlan[] =
    maintenancePlanRows.map((plan) => ({
      ...plan,
      nextDueAt: plan.nextDueAt.toISOString(),
      lastCompletedAt: plan.lastCompletedAt?.toISOString() ?? null,
      machineNo: plan.machine.machineNo,
      machineName: plan.machine.name,
    }));
  const dashboardMaintenanceTickets: ProductionDashboardMaintenanceTicket[] =
    maintenanceTicketRows.map((ticket) => ({
      id: ticket.id,
      workspaceId: ticket.workspaceId,
      machineId: ticket.machineId,
      planId: ticket.planId,
      jobId: ticket.jobId,
      operationScheduleId: ticket.operationScheduleId,
      ticketNo: ticket.ticketNo,
      ticketType: ticket.ticketType,
      priority: ticket.priority,
      status: ticket.status,
      description: ticket.description,
      resolution: ticket.resolution,
      downtimeMinutes: ticket.downtimeMinutes,
      openedAt: ticket.openedAt.toISOString(),
      closedAt: ticket.closedAt?.toISOString() ?? null,
      machineNo: ticket.machine.machineNo,
      machineName: ticket.machine.name,
      planName: ticket.plan?.taskName ?? null,
      jobNo: ticket.job ? textValue(ticket.job.data, "jobNo") : "",
      operation: ticket.operationSchedule?.operation ?? "",
      createdByName: ticket.createdBy?.name || "Production user",
      closedByName: ticket.closedBy?.name || "",
      parts: ticket.parts.map((part) => ({
        id: part.id,
        quantity: part.quantity.toString(),
        issuedAt: part.issuedAt.toISOString(),
        material: part.material,
        issuedByName: part.issuedBy?.name || "Production user",
      })),
    }));
  const dashboardStationStoppages: ProductionDashboardStationStoppage[] = [
    ...stationStoppageRows.map((ticket) => ({
      id: ticket.id,
      machineId: ticket.machineId,
      cause: ticket.ticketType,
      downtimeMinutes: ticket.downtimeMinutes,
      openedAt: ticket.openedAt.toISOString(),
    })),
    ...stationPauseRows.map((pause) => ({
      id: pause.id,
      machineId: pause.machineId,
      cause: pause.reason,
      downtimeMinutes: pause.endedAt
        ? Math.floor(pause.durationSeconds / 60)
        : Math.floor(Math.max(0, analysisCurrentAt.getTime() - pause.startedAt.getTime()) / 60_000),
      openedAt: pause.startedAt.toISOString(),
    })),
  ];
  const dashboardStationRunTotals: ProductionDashboardStationRunTotal[] =
    stationRunRows.map((runTotal) => ({
      scheduleId: runTotal.scheduleId,
      goodQty: runTotal._sum.goodQty ?? 0,
      rejectedQty: runTotal._sum.rejectedQty ?? 0,
    }));
  const [employeeRows, rosterShiftRows, leaveRequestRows, safetyTrainingRows, safetyIncidentRows] =
    productionWorkspaceIds.length
      ? await Promise.all([
          prisma.productionEmployee.findMany({
            where: { workspaceId: { in: productionWorkspaceIds } },
            orderBy: [{ status: "asc" }, { name: "asc" }],
            take: 1000,
            select: {
              id: true,
              workspaceId: true,
              employeeNo: true,
              name: true,
              department: true,
              jobTitle: true,
              machineId: true,
              workArea: true,
              status: true,
              hiredAt: true,
              machine: {
                select: { machineNo: true, name: true },
              },
            },
          }),
          prisma.productionRosterShift.findMany({
            where: { workspaceId: { in: productionWorkspaceIds } },
            orderBy: { startsAt: "desc" },
            take: 1000,
            select: {
              id: true,
              workspaceId: true,
              employeeId: true,
              shiftName: true,
              workCenter: true,
              startsAt: true,
              endsAt: true,
              breakMinutes: true,
              status: true,
              notes: true,
              employee: { select: { employeeNo: true, name: true, department: true } },
              attendance: {
                select: {
                  clockedInAt: true,
                  clockedOutAt: true,
                  overtimeMinutes: true,
                  notes: true,
                },
              },
            },
          }),
          prisma.productionLeaveRequest.findMany({
            where: { workspaceId: { in: productionWorkspaceIds } },
            orderBy: [{ status: "asc" }, { startsAt: "asc" }],
            take: 1000,
            select: {
              id: true,
              workspaceId: true,
              employeeId: true,
              leaveType: true,
              startsAt: true,
              endsAt: true,
              reason: true,
              status: true,
              reviewNotes: true,
              createdAt: true,
              reviewedAt: true,
              employee: { select: { employeeNo: true, name: true, department: true } },
              reviewedBy: { select: { name: true } },
            },
          }),
          prisma.productionSafetyTraining.findMany({
            where: { workspaceId: { in: productionWorkspaceIds } },
            orderBy: [{ expiresAt: "asc" }, { completedAt: "desc" }],
            take: 1000,
            select: {
              id: true,
              workspaceId: true,
              employeeId: true,
              trainingName: true,
              provider: true,
              completedAt: true,
              expiresAt: true,
              notes: true,
              employee: { select: { employeeNo: true, name: true, department: true } },
            },
          }),
          prisma.productionSafetyIncident.findMany({
            where: { workspaceId: { in: productionWorkspaceIds } },
            orderBy: { occurredAt: "desc" },
            take: 500,
            select: {
              id: true,
              workspaceId: true,
              employeeId: true,
              incidentType: true,
              severity: true,
              status: true,
              title: true,
              occurredAt: true,
              location: true,
              description: true,
              immediateAction: true,
              investigationNotes: true,
              correctiveAction: true,
              closedAt: true,
              createdAt: true,
              employee: { select: { employeeNo: true, name: true } },
              createdBy: { select: { name: true } },
              closedBy: { select: { name: true } },
            },
          }),
        ])
      : [[], [], [], [], []];
  const dashboardEmployees: ProductionDashboardEmployee[] = employeeRows.map((employee) => ({
    id: employee.id,
    workspaceId: employee.workspaceId,
    employeeNo: employee.employeeNo,
    name: employee.name,
    department: employee.department,
    jobTitle: employee.jobTitle,
    machineId: employee.machineId,
    machineLabel: employee.machine
      ? `${employee.machine.machineNo} · ${employee.machine.name}`
      : "",
    workArea: employee.workArea,
    status: employee.status,
    hiredAt: employee.hiredAt.toISOString(),
  }));
  const dashboardRosterShifts: ProductionDashboardShift[] = rosterShiftRows.map((shift) => ({
    ...shift,
    startsAt: shift.startsAt.toISOString(),
    endsAt: shift.endsAt.toISOString(),
    attendance: shift.attendance
      ? {
          ...shift.attendance,
          clockedInAt: shift.attendance.clockedInAt.toISOString(),
          clockedOutAt: shift.attendance.clockedOutAt?.toISOString() ?? null,
        }
      : null,
  }));
  const dashboardLeaveRequests: ProductionDashboardLeaveRequest[] = leaveRequestRows.map((request) => ({
    ...request,
    startsAt: request.startsAt.toISOString(),
    endsAt: request.endsAt.toISOString(),
    createdAt: request.createdAt.toISOString(),
    reviewedAt: request.reviewedAt?.toISOString() ?? null,
  }));
  const dashboardSafetyTrainings: ProductionDashboardSafetyTraining[] = safetyTrainingRows.map((training) => ({
    ...training,
    completedAt: training.completedAt.toISOString(),
    expiresAt: training.expiresAt?.toISOString() ?? null,
  }));
  const dashboardSafetyIncidents: ProductionDashboardSafetyIncident[] = safetyIncidentRows.map((incident) => ({
    ...incident,
    occurredAt: incident.occurredAt.toISOString(),
    closedAt: incident.closedAt?.toISOString() ?? null,
    createdAt: incident.createdAt.toISOString(),
  }));
  const [warehousePalletRows, dispatchRows] = dispatchWorkspaceIds.length
    ? await Promise.all([
        prisma.productionWarehousePallet.findMany({
          where: { workspaceId: { in: dispatchWorkspaceIds } },
          orderBy: { receivedAt: "desc" },
          take: 500,
          select: {
            id: true,
            workspaceId: true,
            jobId: true,
            palletNo: true,
            quantityReceived: true,
            quantityAvailable: true,
            unitsPerBundle: true,
            bundlesPerPallet: true,
            bundleCount: true,
            location: true,
            notes: true,
            receivedAt: true,
            job: { select: { data: true } },
          },
        }),
        prisma.productionDispatch.findMany({
          where: { workspaceId: { in: dispatchWorkspaceIds } },
          orderBy: { dispatchedAt: "desc" },
          take: 300,
          select: {
            id: true,
            workspaceId: true,
            jobId: true,
            dispatchNo: true,
            deliveryNoteNo: true,
            status: true,
            vehicleRegistration: true,
            driverName: true,
            route: true,
            notes: true,
            dispatchedAt: true,
            deliveredAt: true,
            receivedBy: true,
            deliveryNotes: true,
            job: {
              select: {
                data: true,
                quote: {
                  select: {
                    currency: true,
                    lines: { select: { itemCode: true, unitPrice: true } },
                  },
                },
              },
            },
            lines: {
              orderBy: { pallet: { palletNo: "asc" } },
              select: {
                quantity: true,
                pallet: { select: { id: true, palletNo: true, location: true } },
              },
            },
          },
        }),
      ])
    : [[], []];
  const dashboardWarehousePallets: ProductionDashboardWarehousePallet[] =
    warehousePalletRows.map((pallet) => ({
      ...pallet,
      jobNo: textValue(pallet.job.data, "jobNo"),
      jobName: textValue(pallet.job.data, "jobName"),
      customer: textValue(pallet.job.data, "customer"),
      receivedAt: pallet.receivedAt.toISOString(),
    }));
  const dashboardDispatches: ProductionDashboardDispatch[] = dispatchRows.map((dispatch) => {
    if (dispatch.status !== "DISPATCHED" && dispatch.status !== "DELIVERED") {
      throw new Error(`Dispatch ${dispatch.id} has an invalid shipment status.`);
    }
    const itemCode = textValue(dispatch.job.data, "itemCode");
    const quotedLine = dispatch.job.quote?.lines.find((line) => line.itemCode === itemCode);
    return {
      ...dispatch,
      status: dispatch.status,
      jobNo: textValue(dispatch.job.data, "jobNo"),
      jobName: textValue(dispatch.job.data, "jobName"),
      customer: textValue(dispatch.job.data, "customer"),
      quotedUnitPrice: quotedLine?.unitPrice.toString() ?? null,
      quoteCurrency: dispatch.job.quote?.currency ?? null,
      dispatchedAt: dispatch.dispatchedAt.toISOString(),
      deliveredAt: dispatch.deliveredAt?.toISOString() ?? null,
      lines: dispatch.lines.map((line) => ({
        palletId: line.pallet.id,
        palletNo: line.pallet.palletNo,
        location: line.pallet.location,
        quantity: line.quantity,
      })),
    };
  });
  const invoiceRows = productionWorkspaceIds.length
    ? await prisma.productionInvoice.findMany({
        where: { workspaceId: { in: productionWorkspaceIds } },
        orderBy: { issuedAt: "desc" },
        take: 500,
        select: {
          id: true,
          workspaceId: true,
          jobId: true,
          dispatchId: true,
          invoiceNo: true,
          customerName: true,
          vatExempt: true,
          jobNo: true,
          customerPO: true,
          status: true,
          currency: true,
          quantity: true,
          unitPrice: true,
          subtotalAmount: true,
          vatRate: true,
          vatAmount: true,
          totalAmount: true,
          amountPaid: true,
          amountCredited: true,
          amountDebited: true,
          issuedAt: true,
          dueAt: true,
          job: { select: { data: true } },
          dispatch: { select: { dispatchNo: true, deliveryNoteNo: true } },
          payments: {
            orderBy: { paidAt: "desc" },
            select: {
              paymentNo: true,
              amount: true,
              method: true,
              reference: true,
              notes: true,
              paidAt: true,
            },
          },
          creditNotes: {
            orderBy: { issuedAt: "desc" },
            select: {
              creditNoteNo: true,
              adjustmentType: true,
              amount: true,
              subtotalAmount: true,
              vatRate: true,
              vatAmount: true,
              previousUnitPrice: true,
              revisedUnitPrice: true,
              reason: true,
              notes: true,
              issuedAt: true,
            },
          },
          debitNotes: {
            orderBy: { issuedAt: "desc" },
            select: {
              debitNoteNo: true,
              amount: true,
              reason: true,
              notes: true,
              issuedAt: true,
            },
          },
        },
      })
    : [];
  const dashboardInvoices: ProductionDashboardInvoice[] = invoiceRows.map((invoice) => {
    if (!isProductionInvoiceStatus(invoice.status)) {
      throw new Error(`Invoice ${invoice.id} has an invalid payment status.`);
    }
    const creditNotes = invoice.creditNotes.map((creditNote) => {
      if (!isProductionCreditNoteType(creditNote.adjustmentType)) {
        throw new Error(`Credit note ${creditNote.creditNoteNo} has an invalid adjustment type.`);
      }
      return {
        ...creditNote,
        adjustmentType: creditNote.adjustmentType,
        amount: creditNote.amount.toString(),
        subtotalAmount: creditNote.subtotalAmount?.toString() ?? null,
        vatRate: creditNote.vatRate?.toString() ?? null,
        vatAmount: creditNote.vatAmount?.toString() ?? null,
        previousUnitPrice: creditNote.previousUnitPrice?.toString() ?? null,
        revisedUnitPrice: creditNote.revisedUnitPrice?.toString() ?? null,
        issuedAt: creditNote.issuedAt.toISOString(),
      };
    });
    return {
      ...invoice,
      status: invoice.status,
      jobName: textValue(invoice.job.data, "jobName"),
      unitPrice: invoice.unitPrice.toString(),
      subtotalAmount: invoice.subtotalAmount.toString(),
      vatRate: invoice.vatRate.toString(),
      vatAmount: invoice.vatAmount.toString(),
      totalAmount: invoice.totalAmount.toString(),
      amountPaid: invoice.amountPaid.toString(),
      amountCredited: invoice.amountCredited.toString(),
      amountDebited: invoice.amountDebited.toString(),
      issuedAt: invoice.issuedAt.toISOString(),
      dueAt: invoice.dueAt.toISOString(),
      dispatchNo: invoice.dispatch.dispatchNo,
      deliveryNoteNo: invoice.dispatch.deliveryNoteNo,
      payments: invoice.payments.map((payment) => ({
        ...payment,
        amount: payment.amount.toString(),
        paidAt: payment.paidAt.toISOString(),
      })),
      creditNotes,
      debitNotes: invoice.debitNotes.map((debitNote) => ({
        ...debitNote,
        amount: debitNote.amount.toString(),
        issuedAt: debitNote.issuedAt.toISOString(),
      })),
    };
  });
  const quoteWorkspaceIds = workspaces
    .filter((workspace) =>
      hasProductionRole(workspace.role, "ORDER_BOOKER") ||
      hasProductionRole(workspace.role, "PRODUCTION"),
    )
    .map((workspace) => workspace.id);
  const quoteRows = quoteWorkspaceIds.length
    ? await prisma.productionQuote.findMany({
        where: { workspaceId: { in: quoteWorkspaceIds } },
        orderBy: [{ createdAt: "desc" }, { version: "desc" }],
        take: 200,
        select: {
          id: true,
          workspaceId: true,
          quoteNo: true,
          version: true,
          status: true,
          currency: true,
          validUntil: true,
          inquiryReference: true,
          notes: true,
          rejectionReason: true,
          totalCost: true,
          totalPrice: true,
          submittedAt: true,
          approvedAt: true,
          rejectedAt: true,
          convertedAt: true,
          createdAt: true,
          customer: { select: { id: true, name: true } },
          createdBy: { select: { name: true } },
          approvedBy: { select: { name: true } },
          lines: {
            orderBy: { id: "asc" },
            select: {
              id: true,
              itemId: true,
              itemCode: true,
              itemName: true,
              boxType: true,
              topLiner: true,
              medium: true,
              bottomLiner: true,
              length: true,
              width: true,
              height: true,
              unit: true,
              quantity: true,
              boardAreaM2: true,
              boardGsm: true,
              paperCostPerKg: true,
              trimWastePercent: true,
              conversionCost: true,
              consumablesCost: true,
              marginPercent: true,
              materialCostPerUnit: true,
              unitCost: true,
              unitPrice: true,
              lineCostTotal: true,
              linePriceTotal: true,
            },
          },
        },
      })
    : [];
  const dashboardQuotes: ProductionDashboardQuote[] = quoteRows.map((quote) => ({
    ...quote,
    workspaceName: workspaceNames.get(quote.workspaceId) ?? "Production workspace",
    validUntil: quote.validUntil.toISOString(),
    totalCost: quote.totalCost.toString(),
    totalPrice: quote.totalPrice.toString(),
    submittedAt: quote.submittedAt?.toISOString() ?? null,
    approvedAt: quote.approvedAt?.toISOString() ?? null,
    rejectedAt: quote.rejectedAt?.toISOString() ?? null,
    convertedAt: quote.convertedAt?.toISOString() ?? null,
    createdAt: quote.createdAt.toISOString(),
    createdByName: quote.createdBy?.name || "Production user",
    approvedByName: quote.approvedBy?.name || "Production user",
    lines: quote.lines.map((line) => ({
      ...line,
      boardAreaM2: line.boardAreaM2.toString(),
      boardGsm: line.boardGsm.toString(),
      paperCostPerKg: line.paperCostPerKg.toString(),
      trimWastePercent: line.trimWastePercent.toString(),
      conversionCost: line.conversionCost.toString(),
      consumablesCost: line.consumablesCost.toString(),
      marginPercent: line.marginPercent.toString(),
      materialCostPerUnit: line.materialCostPerUnit.toString(),
      unitCost: line.unitCost.toString(),
      unitPrice: line.unitPrice.toString(),
      lineCostTotal: line.lineCostTotal.toString(),
      linePriceTotal: line.linePriceTotal.toString(),
    })),
  }));
  const billing = getEffectiveBillingSource(user);
  const cartonTypes = Array.from(new Set([
    "RSC 0201",
    ...createKeylineCatalog(
      hasPremiumAccess(
        billing.subscriptions,
        billing.premiumAccessGranted,
        billing.trialEndsAt,
      ),
    ).definitions.map(({ name }) => name),
  ])).sort((left, right) => left.localeCompare(right));
  const profile = {
    createdBy: (user.name ?? "").slice(0, 100),
    companyName: (user.companyMembership?.company.name ?? user.companyName ?? "").slice(0, 100),
    role: (user.role ?? "").slice(0, 100),
    contact: (
      user.companyMembership?.company.contactPhone ||
      user.companyMembership?.company.contactEmail ||
      user.contact ||
      ""
    ).slice(0, 120),
    address: (user.companyMembership?.company.address ?? user.address ?? "").slice(0, 120),
  };
  const qr = QRCode.create(JSON.stringify(profile), { errorCorrectionLevel: "M" });
  const profileQrCode = Array.from({ length: qr.modules.size }, (_, row) =>
    Array.from({ length: qr.modules.size }, (_, column) => qr.modules.get(row, column) !== 0),
  );

  return (
    <ProductionDashboard
      accountId={user.id}
      accountContent={
        <AccountContent
          searchParams={Promise.resolve({
            billing: params.billing,
            marketing: params.marketing,
          })}
          embedded
        />
      }
      companyContent={
        isCompanyOwner
          ? (
            <>
              <CompanyContent
                embedded
                searchParams={Promise.resolve({
                  updated: params.updated,
                  hrSettingsUpdated: params.hrSettingsUpdated,
                  productionSettingsUpdated: params.productionSettingsUpdated,
                  taxPinRequired: params.taxPinRequired,
                  deliverySetupUpdated: params.deliverySetupUpdated,
                })}
              />
              <CompanyTeamAccessContent
                invited={params.invited === "1"}
                membershipRevoked={params.membershipRevoked === "1"}
                memberTitleUpdated={params.memberTitleUpdated === "1"}
                inviteNotice={
                  typeof params.inviteNotice === "string" ? params.inviteNotice : ""
                }
              />
            </>
          )
          : null
      }
      companyInvitationsContent={companyInvitationsContent}
      accessControlContent={
        isAdmin ? <AccessControlContent /> : null
      }
      isCompanyOwner={isCompanyOwner}
      companyWorkspaceId={user.companyMembership?.company.id ?? ""}
      companyCurrency={user.companyMembership?.company.currency ?? "KES"}
      plateCostPerSquareInch={Number(user.companyMembership?.company.plateCostPerSquareInch ?? 0)}
      openAccountOnLoad={openAccountOnLoad}
      openCompanyOnLoad={openCompanyOnLoad}
      openStationsOnLoad={openStationsOnLoad}
      stationMachineName={stationMachineName}
      machineViewerPinVerified={machineViewerPinVerified}
      canManageMachineViewerPins={canManageMachineViewerPins}
      companyDetailsUpdated={params.updated === "1"}
      companyHrSettingsUpdated={params.hrSettingsUpdated === "1"}
      productionSettingsUpdated={params.productionSettingsUpdated === "1"}
      artworkVersionFormat={user.companyMembership?.company.artworkVersionFormat ?? "V{number}"}
      defaultWarehouseUnitsPerBundle={user.companyMembership?.company.warehouseUnitsPerBundle ?? DEFAULT_WAREHOUSE_UNITS_PER_BUNDLE}
      defaultWarehouseBundlesPerPallet={user.companyMembership?.company.warehouseBundlesPerPallet ?? DEFAULT_WAREHOUSE_BUNDLES_PER_PALLET}
      companyInvitationAccepted={companyInvitationNotice === "accepted"}
      openAccessControlOnLoad={openAccessControlOnLoad}
      accountName={
        user.name ||
        user.companyMembership?.company.name ||
        user.companyName ||
        user.email ||
        "Production user"
      }
      profile={profile}
      profileQrCode={profileQrCode}
      cartonTypes={cartonTypes}
      workspaces={workspaces}
      jobs={dashboardJobsWithScheduledStages}
      originationJobs={originationQueueJobs}
      schedules={dashboardSchedules}
      operationRuns={dashboardOperationRuns}
      qualityInspections={dashboardQualityInspections}
      nonconformances={dashboardNonconformances}
      qualityMetrics={dashboardQualityMetrics}
      materials={dashboardMaterials}
      suppliers={dashboardSuppliers}
      purchaseOrders={dashboardPurchaseOrders}
      stockMovements={dashboardStockMovements}
      paperReels={dashboardPaperReels}
      reelMovements={dashboardReelMovements}
      warehousePallets={dashboardWarehousePallets}
      dispatches={dashboardDispatches}
      invoices={dashboardInvoices}
      tooling={dashboardTooling}
      customers={dashboardCustomers}
      machines={dashboardMachines}
      maintenancePlans={dashboardMaintenancePlans}
      maintenanceTickets={dashboardMaintenanceTickets}
      stationAnalysisDays={dashboardStationAnalysisDays}
      stationStoppages={dashboardStationStoppages}
      stationRunTotals={dashboardStationRunTotals}
      employees={dashboardEmployees}
      rosterShifts={dashboardRosterShifts}
      leaveRequests={dashboardLeaveRequests}
      safetyTrainings={dashboardSafetyTrainings}
      safetyIncidents={dashboardSafetyIncidents}
      quotes={dashboardQuotes}
      isAdmin={isAdmin}
      canManageAccess={isAdmin}
      canManagePayroll={canManagePayroll}
    />
  );
}
