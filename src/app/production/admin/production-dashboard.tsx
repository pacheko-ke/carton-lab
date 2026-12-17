"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { IconType } from "react-icons";
import {
  FiAlertTriangle,
  FiActivity,
  FiBarChart2,
  FiBell,
  FiBriefcase,
  FiCalendar,
  FiCheckCircle,
  FiCheckSquare,
  FiChevronDown,
  FiClipboard,
  FiClock,
  FiDollarSign,
  FiEdit2,
  FiFlag,
  FiGrid,
  FiLayers,
  FiLoader,
  FiLogOut,
  FiMenu,
  FiMonitor,
  FiPackage,
  FiPaperclip,
  FiPenTool,
  FiPlus,
  FiPrinter,
  FiRefreshCw,
  FiSettings,
  FiShoppingCart,
  FiTruck,
  FiTool,
  FiTrash2,
  FiUsers,
  FiX,
  FiZap,
} from "react-icons/fi";
import Image from "next/image";
import BrandLogo from "@/app/brand-logo";
import { ThemeToggleButton } from "@/app/theme-provider";
import PlateCostCalculator from "./plate-cost-calculator";
import {
  getProductionOperationBalance,
  MAX_ARTWORK_FILE_BYTES,
  MAX_ARTWORK_REVISION_COMMENT_LENGTH,
  MAX_PRODUCTION_JOB_FLAG_REASON_LENGTH,
  PRODUCTION_OPERATIONS,
  PRODUCTION_OPERATION_STATUSES,
  PRODUCTION_OPERATION_PAUSE_REASONS,
  PRODUCTION_QUALITY_INSPECTION_TYPES,
  PRODUCTION_QUALITY_CHECK_RESULTS,
  PRODUCTION_NONCONFORMANCE_DISPOSITIONS,
  PRODUCTION_NONCONFORMANCE_SEVERITIES,
  PRODUCTION_NONCONFORMANCE_STATUSES,
  PRODUCTION_ORIGINATION_PRINT_FIELDS,
  PRODUCTION_ITEM_CLOSURE_TYPES,
  PRODUCTION_WORKFLOW_STAGES,
  canEditProductionDispatch,
  canEditProductionPlanning,
  canViewProductionDispatch,
  canViewProductionPlanning,
  hasProductionRole,
  formatProductionArtworkVersion,
  isProductionOriginationQueueStage,
  isProductionOperation,
  isProductionOperationStatus,
  isProductionOperationPauseReason,
  isProductionQualityCheckResult,
  isProductionQualityInspectionType,
  isProductionNonconformanceDisposition,
  isProductionNonconformanceSeverity,
} from "@/lib/production-data";
import {
  DEFAULT_MACHINE_VIEWER_PIN,
  normalizeProductionMachineSlug,
} from "@/lib/production-machine-viewer-shared";
import type {
  ProductionNonconformanceUpdateInput,
  ProductionOperation,
  ProductionOperationPauseReason,
  ProductionOperationStatus,
  ProductionQualityCheckInput,
  ProductionQualityInspectionInput,
  ProductionWorkflowStage,
} from "@/lib/production-data";
import {
  PRODUCTION_MATERIAL_CATEGORIES,
  PRODUCTION_MATERIAL_UNITS,
} from "@/lib/production-supply-data";
import {
  isProductionInvoiceCurrency,
  isProductionPaymentMethod,
  PRODUCTION_INVOICE_CURRENCIES,
  PRODUCTION_PAYMENT_METHODS,
} from "@/lib/production-invoice-data";
import {
  DEFAULT_WAREHOUSE_BUNDLES_PER_PALLET,
  DEFAULT_WAREHOUSE_UNITS_PER_BUNDLE,
  MAX_WAREHOUSE_PALLETS_PER_RECEIPT,
  MAX_WAREHOUSE_PACKING_SIZE,
  receivableFinishedGoodsQuantity,
} from "@/lib/production-warehouse-data";
import {
  calculateProductionQuoteLineCosts,
  type ProductionQuoteLineInput,
} from "@/lib/production-quote-data";
import {
  PRODUCTION_TOOLING_CATEGORIES,
  PRODUCTION_TOOLING_EVENT_TYPES,
  PRODUCTION_TOOLING_OWNERS,
  PRODUCTION_TOOLING_STATUSES,
} from "@/lib/production-tooling-data";
import {
  getProductionMachineMaintenanceWarnings,
  isProductionMachineCompatibleWithOperation,
  isProductionMaintenanceTransitionAllowed,
  PRODUCTION_MACHINE_WORK_CENTERS,
  PRODUCTION_MACHINE_TYPES,
  PRODUCTION_MAINTENANCE_PRIORITIES,
  PRODUCTION_MAINTENANCE_TICKET_TYPES,
  PRODUCTION_MAINTENANCE_TICKET_STATUSES,
} from "@/lib/production-maintenance-data";
import { notifyToast } from "@/app/toast-provider";
import { signOutOfPackStudio } from "@/app/auth-actions";
import type { ProductionAutopilotPlan } from "@/lib/production-autopilot";

const ProductionArtworkPdfPreview = dynamic(
  () => import("./production-artwork-pdf-preview"),
  {
    ssr: false,
    loading: () => (
      <p className="production-chart-empty" role="status">
        Loading PDF preview…
      </p>
    ),
  },
);
import {
  formatProductionEmployeeNumber,
  PRODUCTION_LEAVE_TYPES,
  PRODUCTION_SAFETY_INCIDENT_TYPES,
  PRODUCTION_SAFETY_SEVERITIES,
} from "@/lib/production-hr-data";

export type ProductionDashboardWorkspace = {
  id: string;
  name: string;
  logoUrl: string | null;
  role: string;
  employeeNumberNext: number;
  hrDepartments: string[];
  hrJobTitles: string[];
  hrWorkAreas: string[];
};

type ProductionDashboardCustomerSummary = Pick<ProductionDashboardCustomer, "id" | "name">;

export type ProductionDashboardJob = {
  id: string;
  workspaceId: string;
  workspaceName: string;
  itemId: string | null;
  productArtwork: boolean;
  plainArtwork: boolean;
  latestArtworkVersion: number | null;
  jobNo: string;
  jobName: string;
  customer: string;
  cartonSpec: string;
  size: string;
  flag: { reason: string } | null;
  deliveryDate: string;
  priority: string;
  orderQty: number | null;
  workflowStage: ProductionWorkflowStage;
  autopilotPlan?: ProductionAutopilotPlan | null;
  artworkCount: number;
  updatedAt: string;
};

export type ProductionDashboardSchedule = {
  id: string;
  workspaceId: string;
  workspaceName: string;
  jobId: string;
  jobNo: string;
  jobName: string;
  customer: string;
  operation: ProductionOperation;
  machineId: string | null;
  machineLabel: string;
  workCenter: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  plannedQty: number;
  actualGoodQty: number;
  actualRejectedQty: number;
  runCount: number;
  status: ProductionOperationStatus;
  notes: string;
  activePause: {
    reason: string;
    details: string;
    startedAt: string;
  } | null;
};

type ProductionDashboardAttachment = {
  id: string;
  originalName: string;
  contentType: string;
  size: number;
  version: number;
  revisionComment: string;
  createdAt: string;
};

function isProductionDashboardAttachment(
  value: unknown,
): value is ProductionDashboardAttachment {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return (
    "id" in value &&
    typeof value.id === "string" &&
    "originalName" in value &&
    typeof value.originalName === "string" &&
    "contentType" in value &&
    typeof value.contentType === "string" &&
    "size" in value &&
    typeof value.size === "number" &&
    "version" in value &&
    typeof value.version === "number" &&
    "revisionComment" in value &&
    typeof value.revisionComment === "string" &&
    "createdAt" in value &&
    typeof value.createdAt === "string"
  );
}

export type ProductionDashboardRun = {
  id: string;
  workspaceId: string;
  scheduleId: string;
  operation: ProductionOperation;
  jobNo: string;
  machineLabel: string;
  goodQty: number;
  rejectedQty: number;
  notes: string;
  recordedAt: string;
  recordedByName: string;
};

export type ProductionDashboardQualityInspection = {
  id: string;
  workspaceId: string;
  inspectionNo: string;
  jobId: string;
  jobNo: string;
  jobName: string;
  scheduleId: string | null;
  operation: ProductionOperation | null;
  inspectionType: (typeof PRODUCTION_QUALITY_INSPECTION_TYPES)[number];
  sampleQty: number;
  rejectedQty: number;
  result: "PASS" | "FAIL";
  checks: ProductionQualityCheckInput[];
  notes: string;
  inspectedAt: string;
  inspectorName: string;
};

export type ProductionDashboardNonconformance = {
  id: string;
  workspaceId: string;
  ncrNo: string;
  jobNo: string;
  jobName: string;
  inspectionNo: string | null;
  description: string;
  severity: (typeof PRODUCTION_NONCONFORMANCE_SEVERITIES)[number];
  affectedQty: number;
  disposition: (typeof PRODUCTION_NONCONFORMANCE_DISPOSITIONS)[number];
  status: (typeof PRODUCTION_NONCONFORMANCE_STATUSES)[number];
  rootCause: string;
  correctiveAction: string;
  resolutionNotes: string;
  createdAt: string;
  closedAt: string | null;
  updatedAt: string;
  createdByName: string;
  updatedByName: string;
  resolvedByName: string;
};

export type ProductionDashboardQualityMetrics = {
  workspaceId: string;
  inspections: number;
  passed: number;
  failed: number;
  sampledUnits: number;
  rejectedUnits: number;
  openNcrs: number;
  totalNcrs: number;
};

export type ProductionDashboardMaterial = {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  reorderPoint: string;
  onHand: string;
  active: boolean;
};

export type ProductionDashboardSupplier = {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  active: boolean;
};

export type ProductionDashboardPurchaseOrderLine = {
  id: string;
  orderedQty: string;
  receivedQty: string;
  material: { id: string; code: string; name: string; unit: string };
};

export type ProductionDashboardPurchaseOrder = {
  id: string;
  workspaceId: string;
  orderNo: string;
  status: string;
  expectedAt: string | null;
  deliveryTerms: string;
  notes: string;
  createdAt: string;
  createdByName: string;
  supplier: { id: string; code: string; name: string; email: string | null };
  lines: ProductionDashboardPurchaseOrderLine[];
};

export type ProductionDashboardStockMovement = {
  id: string;
  workspaceId: string;
  type: string;
  quantity: string;
  reference: string | null;
  notes: string;
  createdAt: string;
  material: { id: string; code: string; name: string; unit: string };
  jobId: string | null;
  jobNo: string;
};

export type ProductionDashboardPaperReel = {
  id: string;
  workspaceId: string;
  materialId: string;
  supplierId: string | null;
  purchaseOrderLineId: string | null;
  parentReelId: string | null;
  reelNo: string;
  barcode: string;
  batchNo: string;
  widthMm: string;
  gsm: string;
  receivedWeightKg: string;
  availableWeightKg: string;
  status: string;
  storageLocation: string;
  notes: string;
  receivedAt: string;
  material: { id: string; code: string; name: string };
  supplier: { id: string; name: string } | null;
  purchaseOrderNo: string | null;
  parentReel: { id: string; reelNo: string } | null;
};

export type ProductionDashboardReelMovement = {
  id: string;
  workspaceId: string;
  reelId: string;
  relatedReelId: string | null;
  jobId: string | null;
  reelNo: string;
  relatedReelNo: string | null;
  jobNo: string;
  jobName: string;
  type: string;
  deltaKg: string;
  notes: string;
  createdAt: string;
  createdByName: string;
};

type ProductionDashboardItem = {
  id: string;
  itemCode: string;
  customerId: string | null;
  active: boolean;
  name: string;
  boxType: string;
  closureType: string | null;
  topLiner: string;
  medium: string;
  bottomLiner: string;
  length: string;
  width: string;
  height: string;
  unit: "mm" | "in";
};

type ProductionOrderLineDraft = {
  id: string;
  itemId: string;
  orderQty: string;
};

export type ProductionDashboardCustomer = {
  id: string;
  workspaceId: string;
  name: string;
  active: boolean;
  kraPin: string | null;
  vatExempt: boolean;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
};

export type ProductionDashboardQuoteLine = {
  id: string;
  itemId: string | null;
  itemCode: string;
  itemName: string;
  boxType: string;
  topLiner: string;
  medium: string;
  bottomLiner: string;
  length: string;
  width: string;
  height: string;
  unit: string;
  quantity: number;
  boardAreaM2: string;
  boardGsm: string;
  paperCostPerKg: string;
  trimWastePercent: string;
  conversionCost: string;
  consumablesCost: string;
  marginPercent: string;
  materialCostPerUnit: string;
  unitCost: string;
  unitPrice: string;
  lineCostTotal: string;
  linePriceTotal: string;
};

export type ProductionDashboardQuote = {
  id: string;
  workspaceId: string;
  workspaceName: string;
  quoteNo: string;
  version: number;
  status: string;
  currency: string;
  validUntil: string;
  inquiryReference: string;
  notes: string;
  rejectionReason: string;
  totalCost: string;
  totalPrice: string;
  submittedAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  convertedAt: string | null;
  createdAt: string;
  customer: { id: string; name: string };
  createdByName: string;
  approvedByName: string;
  lines: ProductionDashboardQuoteLine[];
};

export type ProductionDashboardWarehousePallet = {
  id: string;
  workspaceId: string;
  jobId: string;
  palletNo: string;
  quantityReceived: number;
  quantityAvailable: number;
  unitsPerBundle: number | null;
  bundlesPerPallet: number | null;
  bundleCount: number | null;
  location: string;
  notes: string;
  receivedAt: string;
  jobNo: string;
  jobName: string;
  customer: string;
};

type RecentWarehouseReceiptPallet = {
  palletNo: string;
  quantityReceived: number;
  bundleCount: number;
  unitsPerBundle: number;
};

function getWarehousePalletBundleSummary(
  pallet: Pick<
    ProductionDashboardWarehousePallet,
    "quantityReceived" | "unitsPerBundle" | "bundlesPerPallet" | "bundleCount"
  >,
): string | null {
  const { unitsPerBundle, bundlesPerPallet, bundleCount, quantityReceived } = pallet;
  if (
    unitsPerBundle === null ||
    bundlesPerPallet === null ||
    bundleCount === null ||
    unitsPerBundle < 1 ||
    bundlesPerPallet < 1 ||
    bundleCount < 1
  ) {
    return null;
  }
  const lastBundleQuantity = quantityReceived % unitsPerBundle || unitsPerBundle;
  const partialBundle = lastBundleQuantity < unitsPerBundle
    ? ` · final bundle ${lastBundleQuantity} cartons`
    : "";
  return `${bundleCount} bundle${bundleCount === 1 ? "" : "s"} · ${unitsPerBundle} cartons/bundle${partialBundle} · up to ${bundlesPerPallet} bundles/pallet`;
}

export type ProductionDashboardDispatch = {
  id: string;
  workspaceId: string;
  jobId: string;
  dispatchNo: string;
  deliveryNoteNo: string;
  status: "DISPATCHED" | "DELIVERED";
  vehicleRegistration: string;
  driverName: string;
  route: string;
  notes: string;
  dispatchedAt: string;
  deliveredAt: string | null;
  receivedBy: string;
  deliveryNotes: string;
  jobNo: string;
  jobName: string;
  customer: string;
  quotedUnitPrice: string | null;
  quoteCurrency: string | null;
  lines: Array<{
    palletId: string;
    palletNo: string;
    location: string;
    quantity: number;
  }>;
};

export type ProductionDashboardInvoice = {
  id: string;
  workspaceId: string;
  jobId: string;
  dispatchId: string;
  invoiceNo: string;
  customerName: string;
  vatExempt: boolean;
  jobNo: string;
  jobName: string;
  customerPO: string;
  status: "OPEN" | "PARTIALLY_PAID" | "PAID" | "CREDITED";
  currency: string;
  quantity: number;
  unitPrice: string;
  subtotalAmount: string;
  vatRate: string;
  vatAmount: string;
  totalAmount: string;
  amountPaid: string;
  amountCredited: string;
  amountDebited: string;
  issuedAt: string;
  dueAt: string;
  dispatchNo: string;
  deliveryNoteNo: string;
  payments: Array<{
    paymentNo: string;
    amount: string;
    method: string;
    reference: string;
    notes: string;
    paidAt: string;
  }>;
  creditNotes: Array<{
    creditNoteNo: string;
    adjustmentType: "MANUAL" | "PRICE_DIFFERENCE";
    amount: string;
    subtotalAmount: string | null;
    vatRate: string | null;
    vatAmount: string | null;
    previousUnitPrice: string | null;
    revisedUnitPrice: string | null;
    reason: string;
    notes: string;
    issuedAt: string;
  }>;
  debitNotes: Array<{
    debitNoteNo: string;
    amount: string;
    reason: string;
    notes: string;
    issuedAt: string;
  }>;
};

export type ProductionDashboardToolingEvent = {
  id: string;
  eventType: string;
  description: string;
  createdAt: string;
  jobId: string | null;
  jobNo: string;
  createdByName: string;
};

export type ProductionDashboardTooling = {
  id: string;
  workspaceId: string;
  toolNo: string;
  name: string;
  category: string;
  ownerType: string;
  customerId: string | null;
  customerName: string | null;
  storageLocation: string;
  status: string;
  usageCount: number;
  wearNotes: string;
  notes: string;
  updatedAt: string;
  events: ProductionDashboardToolingEvent[];
};

export type ProductionDashboardMachine = {
  id: string;
  workspaceId: string;
  machineNo: string;
  name: string;
  machineType: string;
  workCenter: string;
  location: string;
  status: string;
};

export type ProductionDashboardMaintenancePlan = {
  id: string;
  workspaceId: string;
  machineId: string;
  taskName: string;
  intervalDays: number;
  nextDueAt: string;
  lastCompletedAt: string | null;
  instructions: string;
  active: boolean;
  machineNo: string;
  machineName: string;
};

export type ProductionDashboardMaintenanceTicket = {
  id: string;
  workspaceId: string;
  machineId: string;
  planId: string | null;
  jobId: string | null;
  operationScheduleId: string | null;
  ticketNo: string;
  ticketType: string;
  priority: string;
  status: string;
  description: string;
  resolution: string;
  downtimeMinutes: number;
  openedAt: string;
  closedAt: string | null;
  machineNo: string;
  machineName: string;
  planName: string | null;
  jobNo: string;
  operation: string;
  createdByName: string;
  closedByName: string;
  parts: Array<{
    id: string;
    quantity: string;
    issuedAt: string;
    material: { id: string; code: string; name: string; unit: string };
    issuedByName: string;
  }>;
};

export type ProductionDashboardStationStoppage = {
  id: string;
  machineId: string;
  cause: string;
  downtimeMinutes: number;
  openedAt: string;
};

export type ProductionDashboardStationRunTotal = {
  scheduleId: string;
  goodQty: number;
  rejectedQty: number;
};

export type ProductionDashboardEmployee = {
  id: string;
  workspaceId: string;
  employeeNo: string;
  name: string;
  department: string;
  jobTitle: string;
  machineId: string | null;
  machineLabel: string;
  workArea: string;
  status: string;
  hiredAt: string;
};

export type ProductionDashboardShift = {
  id: string;
  workspaceId: string;
  employeeId: string;
  shiftName: string;
  workCenter: string;
  startsAt: string;
  endsAt: string;
  breakMinutes: number;
  status: string;
  notes: string;
  employee: { employeeNo: string; name: string; department: string };
  attendance: {
    clockedInAt: string;
    clockedOutAt: string | null;
    overtimeMinutes: number;
    notes: string;
  } | null;
};

export type ProductionDashboardLeaveRequest = {
  id: string;
  workspaceId: string;
  employeeId: string;
  leaveType: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  status: string;
  reviewNotes: string;
  createdAt: string;
  reviewedAt: string | null;
  employee: { employeeNo: string; name: string; department: string };
  reviewedBy: { name: string | null } | null;
};

export type ProductionDashboardSafetyTraining = {
  id: string;
  workspaceId: string;
  employeeId: string;
  trainingName: string;
  provider: string;
  completedAt: string;
  expiresAt: string | null;
  notes: string;
  employee: { employeeNo: string; name: string; department: string };
};

export type ProductionDashboardSafetyIncident = {
  id: string;
  workspaceId: string;
  employeeId: string | null;
  incidentType: string;
  severity: string;
  status: string;
  title: string;
  occurredAt: string;
  location: string;
  description: string;
  immediateAction: string;
  investigationNotes: string;
  correctiveAction: string;
  closedAt: string | null;
  createdAt: string;
  employee: { employeeNo: string; name: string } | null;
  createdBy: { name: string | null } | null;
  closedBy: { name: string | null } | null;
};

type ProductionDashboardNotification = {
  id: string;
  jobId: string;
  jobNo: string;
  title: string;
  message: string;
  href: string;
  readAt: string | null;
  createdAt: string;
};

type Props = {
  accountId: string;
  accountContent: ReactNode;
  companyContent: ReactNode;
  companyInvitationsContent: ReactNode;
  accessControlContent: ReactNode;
  isCompanyOwner: boolean;
  companyWorkspaceId: string;
  companyCurrency: string;
  plateCostPerSquareInch: number;
  openAccountOnLoad: boolean;
  openCompanyOnLoad: boolean;
  openStationsOnLoad: boolean;
  stationMachineName: string;
  machineViewerPinVerified: boolean;
  canManageMachineViewerPins: boolean;
  companyDetailsUpdated: boolean;
  companyHrSettingsUpdated: boolean;
  productionSettingsUpdated: boolean;
  companyInvitationAccepted: boolean;
  artworkVersionFormat: string;
  defaultWarehouseUnitsPerBundle: number;
  defaultWarehouseBundlesPerPallet: number;
  openAccessControlOnLoad: boolean;
  accountName: string;
  profile: {
    createdBy: string;
    companyName: string;
    role: string;
    contact: string;
    address: string;
  };
  profileQrCode: boolean[][];
  cartonTypes: string[];
  workspaces: ProductionDashboardWorkspace[];
  jobs: ProductionDashboardJob[];
  originationJobs: ProductionDashboardJob[];
  schedules: ProductionDashboardSchedule[];
  operationRuns: ProductionDashboardRun[];
  qualityInspections: ProductionDashboardQualityInspection[];
  nonconformances: ProductionDashboardNonconformance[];
  qualityMetrics: ProductionDashboardQualityMetrics[];
  materials: ProductionDashboardMaterial[];
  suppliers: ProductionDashboardSupplier[];
  purchaseOrders: ProductionDashboardPurchaseOrder[];
  stockMovements: ProductionDashboardStockMovement[];
  paperReels: ProductionDashboardPaperReel[];
  reelMovements: ProductionDashboardReelMovement[];
  warehousePallets: ProductionDashboardWarehousePallet[];
  dispatches: ProductionDashboardDispatch[];
  invoices: ProductionDashboardInvoice[];
  tooling: ProductionDashboardTooling[];
  customers: ProductionDashboardCustomer[];
  machines: ProductionDashboardMachine[];
  maintenancePlans: ProductionDashboardMaintenancePlan[];
  maintenanceTickets: ProductionDashboardMaintenanceTicket[];
  stationAnalysisDays: string[];
  stationStoppages: ProductionDashboardStationStoppage[];
  stationRunTotals: ProductionDashboardStationRunTotal[];
  employees: ProductionDashboardEmployee[];
  rosterShifts: ProductionDashboardShift[];
  leaveRequests: ProductionDashboardLeaveRequest[];
  safetyTrainings: ProductionDashboardSafetyTraining[];
  safetyIncidents: ProductionDashboardSafetyIncident[];
  quotes: ProductionDashboardQuote[];
  isAdmin: boolean;
  canManageAccess: boolean;
  canManagePayroll: boolean;
};

type ProductionReportView =
  | "report-orders"
  | "report-production"
  | "report-quality"
  | "report-material-stock"
  | "report-material-movements"
  | "report-purchase-orders"
  | "report-dispatch"
  | "report-receivables"
  | "report-quotes"
  | "report-maintenance"
  | "report-paper-reels"
  | "report-reel-movements";

const PRODUCTION_REPORT_NAV_ITEMS: Array<{
  id: ProductionReportView;
  label: string;
}> = [
  { id: "report-orders", label: "Order register" },
  { id: "report-production", label: "Production plan vs actual" },
  { id: "report-quality", label: "Inspections & nonconformances" },
  { id: "report-material-stock", label: "Material stock snapshot" },
  { id: "report-material-movements", label: "Material movement ledger" },
  { id: "report-purchase-orders", label: "Purchase order commitments" },
  { id: "report-dispatch", label: "Dispatch & warehouse" },
  { id: "report-receivables", label: "Customer receivables & aging" },
  { id: "report-quotes", label: "Quote pipeline" },
  { id: "report-maintenance", label: "Maintenance & downtime" },
  { id: "report-paper-reels", label: "Paper reel stock" },
  { id: "report-reel-movements", label: "Paper reel movement ledger" },
];

type DashboardView =
  | "overview"
  | "autopilot"
  | "account"
  | "company"
  | "access-control"
  | "jobs"
  | "origination"
  | "quotes"
  | "planning"
  | "stations"
  | "execution"
  | "quality"
  | "Printing"
  | "customers"
  | "products"
  | "procurement"
  | "inventory"
  | "reels"
  | "warehouse"
  | "invoicing"
  | "credit-notes"
  | "debit-notes"
  | "tooling"
  | "maintenance"
  | "hr"
  | "job-sheet"
  | "order-detail"
  | "printing-detail"
  | ProductionReportView
  | ProductionWorkflowStage;

type WorkspaceNavGroup =
  | "orders"
  | "order-booking"
  | "customers"
  | "products"
  | "production"
  | "supply"
  | "delivery"
  | "finance"
  | "reports"
  | "assets"
  | "people";

const STAGE_DETAILS: Record<ProductionWorkflowStage | "planning" | "stations" | "execution" | "quality" | "procurement" | "inventory" | "reels" | "warehouse" | "invoicing" | "tooling" | "maintenance" | "hr", string> = {
  "Order Booking": "Enter customer orders to start the production workflow",
  Origination: "Job details, customer requirements and carton specification",
  "Paper Booking": "Board specifications, material requirements and reel planning",
  "Board Production": "Converting, quality checks and board production tracking",
  Printing: "Print setup, artwork references and print instructions",
  Dispatch: "Packing, delivery details and final approvals",
  planning: "Schedule production operations by registered machine and planned quantity",
  stations: "Review machine output, plan attainment, and logged downtime",
  execution: "Record actual production output, rejects, and operation completion",
  quality: "Inspect carton quality, manage nonconformances, and verify corrective actions",
  procurement: "Manage suppliers, material purchasing, and goods receipts",
  inventory: "Track material stock, job issues, and inventory adjustments",
  reels: "Register paper reels, issue them to jobs, trace batches, and manage remnants",
  warehouse: "Receive quality-released cartons, track pallet locations, and dispatch customer orders",
  invoicing: "Issue dispatch invoices, record collections, credits, and customer balances",
  tooling: "Track dies, print plates, cylinders, anilox rolls, storage, usage, and repairs",
  maintenance: "Maintain machine assets, preventive schedules, breakdown tickets, spare parts, and downtime",
  hr: "Maintain employee records, shift rosters, attendance, leave approvals, and safety training",
};

const WORKSPACE_GROUPS: Array<{ id: WorkspaceNavGroup; label: string }> = [
  { id: "orders", label: "Overview & orders" },
  { id: "order-booking", label: "Order Booking" },
  { id: "customers", label: "Customers" },
  { id: "products", label: "Products" },
  { id: "production", label: "Production" },
  { id: "supply", label: "Inventory & supply" },
  { id: "delivery", label: "Delivery" },
  { id: "finance", label: "Finance" },
  { id: "reports", label: "Reports" },
  { id: "assets", label: "Assets & maintenance" },
  { id: "people", label: "People & safety" },
];

const WORKSPACE_ITEMS: Array<{
  id: DashboardView;
  label: string;
  icon: IconType;
  group: WorkspaceNavGroup;
}> = [
  { id: "overview", label: "Overview", icon: FiGrid, group: "orders" },
  { id: "jobs", label: "All jobs", icon: FiBriefcase, group: "orders" },
  { id: "Order Booking", label: "Order Booking", icon: FiClipboard, group: "order-booking" },
  { id: "origination", label: "Origination", icon: FiPenTool, group: "production" },
  { id: "quotes", label: "Costing & quotes", icon: FiDollarSign, group: "orders" },
  { id: "customers", label: "Customers", icon: FiUsers, group: "customers" },
  { id: "products", label: "Products", icon: FiPackage, group: "products" },
  { id: "planning", label: "Planning & scheduling", icon: FiCalendar, group: "production" },
  { id: "autopilot", label: "Autopilot", icon: FiZap, group: "production" },
  { id: "execution", label: "Shop floor execution", icon: FiActivity, group: "production" },
  { id: "quality", label: "Quality management", icon: FiCheckSquare, group: "production" },
  { id: "Printing", label: "Printing", icon: FiPrinter, group: "production" },
  { id: "procurement", label: "Procurement", icon: FiShoppingCart, group: "supply" },
  { id: "inventory", label: "Inventory & WIP", icon: FiPackage, group: "supply" },
  { id: "reels", label: "Paper reel traceability", icon: FiLayers, group: "supply" },
  { id: "warehouse", label: "Warehouse & dispatch", icon: FiTruck, group: "delivery" },
  { id: "invoicing", label: "Invoicing & collections", icon: FiDollarSign, group: "finance" },
  { id: "credit-notes", label: "Credit notes", icon: FiDollarSign, group: "finance" },
  { id: "debit-notes", label: "Debit notes", icon: FiDollarSign, group: "finance" },
  ...PRODUCTION_REPORT_NAV_ITEMS.map((report) => ({
    ...report,
    icon: FiBarChart2,
    group: "reports" as const,
  })),
  { id: "tooling", label: "Tooling management", icon: FiTool, group: "assets" },
  { id: "maintenance", label: "Maintenance (CMMS)", icon: FiSettings, group: "assets" },
  { id: "hr", label: "HR & safety", icon: FiUsers, group: "people" },
];

function isProductionReportView(view: DashboardView): view is ProductionReportView {
  return PRODUCTION_REPORT_NAV_ITEMS.some((report) => report.id === view);
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function isValidDateKey(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return !Number.isNaN(date.getTime()) && dateKey(date) === value;
}

function formatDate(value: string) {
  if (!isValidDateKey(value)) return "Not scheduled";
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function stageClass(stage: ProductionWorkflowStage) {
  return `production-stage-tag stage-${stage.toLowerCase().replaceAll(" ", "-")}`;
}

function JobTable({
  jobs,
  onOpen,
  onArtworkUploaded,
  onCreate,
  actionLabel = "Open",
  numberLabel = "Job sheet no.",
  emptyHeading = "No shared jobs here yet",
  emptyDescription = "Create a job sheet or choose another workspace or stage.",
  showArtwork = false,
  showDelivery = true,
  showWorkspace = true,
  showPrintingMachine = false,
  printingMachineForJob,
  artworkVersionFormat = "V{number}",
  canOpenJobSheet = true,
  canOpenJobSheetForJob,
  jobNameOpensArtworkHistory = false,
  canFlagJobs = false,
  canResolveJobFlag,
  onFlagChanged,
  onEditPrintDetails,
  onArtworkHistory,
  onRegisterArtworkUploadTrigger,
}: {
  jobs: ProductionDashboardJob[];
  onOpen: (job: ProductionDashboardJob) => void;
  onCreate?: () => void;
  canOpenJobSheet?: boolean;
  canOpenJobSheetForJob?: (job: ProductionDashboardJob) => boolean;
  actionLabel?: string;
  numberLabel?: string;
  emptyHeading?: string;
  emptyDescription?: string;
  showArtwork?: boolean;
  showDelivery?: boolean;
  showWorkspace?: boolean;
  showPrintingMachine?: boolean;
  printingMachineForJob?: (job: ProductionDashboardJob) => string;
  artworkVersionFormat?: string;
  onArtworkUploaded?: () => void;
  onArtworkHistory?: (job: ProductionDashboardJob) => void;
  onRegisterArtworkUploadTrigger?: (
    jobId: string,
    trigger: (() => void) | null,
  ) => void;
  canFlagJobs?: boolean;
  canResolveJobFlag?: (job: ProductionDashboardJob) => boolean;
  onFlagChanged?: () => void;
  onEditPrintDetails?: (job: ProductionDashboardJob) => void;
  jobNameOpensArtworkHistory?: boolean;
}) {
  if (!jobs.length) {
    return (
      <div className="production-empty-state">
        <span className="production-empty-mark" aria-hidden="true"><FiBriefcase /></span>
        <h3>{emptyHeading}</h3>
        <p>{emptyDescription}</p>
        {onCreate && (
          <button className="production-primary-button" onClick={onCreate} type="button">
            Open job sheet
          </button>
        )}
      </div>
    );
  }

  const showJobSheetActions = canOpenJobSheet &&
    jobs.some((job) => canOpenJobSheetForJob?.(job) ?? true);

  return (
    <div className="production-table-scroll">
      <table className="production-jobs-table">
        <thead>
          <tr>
            <th scope="col">{numberLabel}</th>
            <th scope="col">Job</th>
            <th scope="col">Carton spec</th>
            <th scope="col">Size</th>
            <th scope="col">Customer</th>
            <th scope="col">Stage</th>
            {showPrintingMachine && <th scope="col">Printing machine</th>}
            <th scope="col">Flag / reason</th>
            {showArtwork && <th scope="col">Latest version</th>}
            {showDelivery && <th scope="col">Delivery</th>}
            <th scope="col" className="production-number-cell">Order qty</th>
            {showWorkspace && <th scope="col">Workspace</th>}
            {(showArtwork || showJobSheetActions) && (
              <th scope="col">
                {showArtwork ? "Artwork / print details" : <span className="sr-only">Action</span>}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => {
            const canOpenThisJob = canOpenJobSheet &&
              (canOpenJobSheetForJob?.(job) ?? true);

            return (
            <tr key={job.id}>
              <td>
                <strong>
                  {jobNameOpensArtworkHistory && canOpenThisJob ? (
                    <button
                      className="production-table-action"
                      onClick={() => onOpen(job)}
                      type="button"
                    >
                      {job.jobNo || "—"}
                    </button>
                  ) : job.jobNo || "—"}
                </strong>
              </td>
              <td>
                {jobNameOpensArtworkHistory && onArtworkHistory ? (
                  <button
                    className="production-table-action"
                    onClick={() => onArtworkHistory?.(job)}
                    type="button"
                  >
                    {job.jobName || "—"}
                  </button>
                ) : job.jobName || "—"}
              </td>
              <td>{job.cartonSpec || "—"}</td>
              <td>{job.size || "—"}</td>
              <td>{job.customer || "—"}</td>
              <td><span className={stageClass(job.workflowStage)}>{job.workflowStage}</span></td>
              {showPrintingMachine && (
                <td>{printingMachineForJob?.(job) ?? "Not scheduled"}</td>
              )}
              <td>
                <JobFlagControl
                  canFlag={canFlagJobs && isProductionOriginationQueueStage(job.workflowStage)}
                  canResolve={canResolveJobFlag?.(job) ?? false}
                  job={job}
                  onChanged={onFlagChanged}
                />
              </td>
              {showArtwork && (
                <td>
                  {job.plainArtwork
                    ? "Plain"
                    : job.latestArtworkVersion
                      ? formatProductionArtworkVersion(job.latestArtworkVersion, artworkVersionFormat)
                      : "—"}
                </td>
              )}
              {showDelivery && <td>{formatDate(job.deliveryDate)}</td>}
              <td className="production-number-cell">
                {job.orderQty === null ? "—" : job.orderQty.toLocaleString("en-KE")}
              </td>
              {showWorkspace && <td>{job.workspaceName}</td>}
              {(showArtwork || showJobSheetActions) && (
                <td>
                  {showArtwork ? (
                    <div className="production-job-row-actions">
                      {onEditPrintDetails && (
                        <button
                          aria-label={`Update print details for ${job.jobNo || "job"}`}
                          className="production-table-action production-job-icon-action"
                          onClick={() => onEditPrintDetails(job)}
                          title="Update print details"
                          type="button"
                        >
                          <FiEdit2 aria-hidden="true" />
                        </button>
                      )}
                      <ArtworkUploadButton
                        job={job}
                        onRegisterUploadTrigger={onRegisterArtworkUploadTrigger}
                        onUploaded={onArtworkUploaded}
                      />
                    </div>
                  ) : canOpenJobSheet && (canOpenJobSheetForJob?.(job) ?? true) ? (
                    <button
                      className="production-table-action"
                      onClick={() => onOpen(job)}
                      type="button"
                    >
                      {actionLabel}
                    </button>
                  ) : (
                    "—"
                  )}
                </td>
              )}
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function filterProductionDashboardJobs(
  jobs: ProductionDashboardJob[],
  search: string,
  workflowStage: string,
  deliveryDateFrom = "",
  deliveryDateTo = "",
): ProductionDashboardJob[] {
  const query = search.trim().toLowerCase();
  return jobs.filter((job) => {
    if (workflowStage !== "all" && job.workflowStage !== workflowStage) return false;
    if ((deliveryDateFrom || deliveryDateTo) && !job.deliveryDate) return false;
    if (deliveryDateFrom && job.deliveryDate < deliveryDateFrom) return false;
    if (deliveryDateTo && job.deliveryDate > deliveryDateTo) return false;
    if (!query) return true;

    return [
      job.jobNo,
      job.jobName,
      job.customer,
      job.cartonSpec,
      job.size,
      job.workflowStage,
      job.workspaceName,
      job.deliveryDate,
      job.priority,
      job.orderQty === null ? "" : String(job.orderQty),
    ].some((value) => value.toLowerCase().includes(query));
  });
}

function ProductionJobFilters({
  search,
  onSearchChange,
  workflowStage,
  onWorkflowStageChange,
  searchLabel = "Search jobs",
  deliveryDateFrom,
  onDeliveryDateFromChange,
  deliveryDateTo,
  onDeliveryDateToChange,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  workflowStage: string;
  onWorkflowStageChange: (value: string) => void;
  searchLabel?: string;
  deliveryDateFrom?: string;
  onDeliveryDateFromChange?: (value: string) => void;
  deliveryDateTo?: string;
  onDeliveryDateToChange?: (value: string) => void;
}) {
  const hasDeliveryDateFilter = deliveryDateFrom !== undefined &&
    onDeliveryDateFromChange !== undefined &&
    deliveryDateTo !== undefined &&
    onDeliveryDateToChange !== undefined;
  return (
    <div className={`production-job-filters${hasDeliveryDateFilter ? " production-job-filters-with-dates" : ""}`}>
      <label className="production-catalog-search">
        <span>{searchLabel}</span>
        <input
          aria-label={searchLabel}
          onChange={(event) => onSearchChange(event.currentTarget.value)}
          placeholder="Job number, name, customer, specification…"
          type="search"
          value={search}
        />
      </label>
      <label className="production-workspace-filter">
        <span>Workflow stage</span>
        <select
          aria-label="Filter jobs by workflow stage"
          onChange={(event) => onWorkflowStageChange(event.currentTarget.value)}
          value={workflowStage}
        >
          <option value="all">All stages</option>
          {PRODUCTION_WORKFLOW_STAGES.map((stage) => (
            <option key={stage} value={stage}>{stage}</option>
          ))}
        </select>
      </label>
      {hasDeliveryDateFilter && (
        <>
          <label className="production-catalog-search">
            <span>Delivery date from</span>
            <input
              aria-label="Filter orders from delivery date"
              onChange={(event) => onDeliveryDateFromChange(event.currentTarget.value)}
              type="date"
              value={deliveryDateFrom}
            />
          </label>
          <label className="production-catalog-search">
            <span>Delivery date to</span>
            <input
              aria-label="Filter orders to delivery date"
              onChange={(event) => onDeliveryDateToChange(event.currentTarget.value)}
              type="date"
              value={deliveryDateTo}
            />
          </label>
        </>
      )}
    </div>
  );
}

type OriginationPrintField =
  (typeof PRODUCTION_ORIGINATION_PRINT_FIELDS)[number];

const ORIGINATION_PRINT_FIELD_DETAILS: Record<
  OriginationPrintField,
  { label: string; maxLength: number; multiline?: boolean }
> = {
  printing: { label: "Job print status", maxLength: 10 },
  printMethod: { label: "Printing method", maxLength: 80 },
  printColor: { label: "Individual print colours (one per line)", maxLength: 300, multiline: true },
  inkType: { label: "Ink type", maxLength: 60 },
  artwork: { label: "Artwork description", maxLength: 80 },
  artworkRef: { label: "Artwork reference", maxLength: 80 },
  plateRef: { label: "Plate / cylinder", maxLength: 80 },
  printArea: { label: "Print area", maxLength: 60 },
  registration: { label: "Registration", maxLength: 30 },
  registrationTolerance: { label: "Registration tolerance", maxLength: 30 },
  printPosition: { label: "Print position", maxLength: 80 },
  printInstructions: { label: "Print instructions", maxLength: 300, multiline: true },
};

function OriginationPrintDetailsForm({
  job,
  onCancel,
  onSaved,
}: {
  job: ProductionDashboardJob;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [details, setDetails] = useState<Record<OriginationPrintField, string>>({
    printing: "",
    printMethod: "",
    printColor: "",
    inkType: "",
    artwork: "",
    artworkRef: "",
    plateRef: "",
    printArea: "",
    registration: "",
    registrationTolerance: "",
    printPosition: "",
    printInstructions: "",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    requestProductionJson(`/api/production/jobs/${encodeURIComponent(job.id)}`, {
      method: "GET",
    })
      .then((result) => {
        if (!isRecord(result.job) || !isRecord(result.job.data)) {
          throw new Error("The server returned invalid job details.");
        }
        const jobData = result.job.data;
        const storedPrinting = typeof jobData.printing === "string"
          ? jobData.printing.trim()
          : "";
        const normalizedPrinting = storedPrinting.toLowerCase();
        const printing = normalizedPrinting === "plain" ||
          normalizedPrinting === "no" ||
          normalizedPrinting === "none" ||
          normalizedPrinting === "unprinted"
          ? "Plain"
          : storedPrinting
            ? "Printed"
            : "";
        const hasPrinting = printing === "Printed";
        if (active) {
          setDetails({
            printing,
            printMethod: hasPrinting && typeof jobData.printMethod === "string" ? jobData.printMethod : "",
            printColor: hasPrinting && typeof jobData.printColor === "string"
              ? jobData.printColor.split(/\r?\n|,\s*/).filter(Boolean).join("\n")
              : "",
            inkType: hasPrinting && typeof jobData.inkType === "string" ? jobData.inkType : "",
            artwork: hasPrinting && typeof jobData.artwork === "string" ? jobData.artwork : "",
            artworkRef: hasPrinting && typeof jobData.artworkRef === "string" ? jobData.artworkRef : "",
            plateRef: hasPrinting && typeof jobData.plateRef === "string" ? jobData.plateRef : "",
            printArea: hasPrinting && typeof jobData.printArea === "string" ? jobData.printArea : "",
            registration: hasPrinting && typeof jobData.registration === "string" ? jobData.registration : "",
            registrationTolerance: hasPrinting && typeof jobData.registrationTolerance === "string"
              ? jobData.registrationTolerance
              : "",
            printPosition: hasPrinting && typeof jobData.printPosition === "string" ? jobData.printPosition : "",
            printInstructions: hasPrinting && typeof jobData.printInstructions === "string"
              ? jobData.printInstructions
              : "",
          });
        }
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "Could not load print details.");
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [job.id]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      const result = await requestProductionJson(`/api/production/jobs/${encodeURIComponent(job.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ data: details }),
      });
      if (!isRecord(result.job) || result.job.id !== job.id) {
        throw new Error("Print details were not saved to the selected job.");
      }
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save print details.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="production-origination-print-form production-planning-form" onSubmit={submit}>
      <div className="production-order-booking-heading">
        <h2>Printing details · {job.jobNo || job.jobName || "Selected job"}</h2>
        <p>Update the print specifications for this job. Other job details remain unchanged.</p>
      </div>
      {isLoading ? (
        <p className="production-quote-message" role="status">Loading print details…</p>
      ) : (
        <div className="production-origination-print-fields">
          {PRODUCTION_ORIGINATION_PRINT_FIELDS.map((field) => {
            const metadata = ORIGINATION_PRINT_FIELD_DETAILS[field];
            if (field !== "printing" && details.printing !== "Printed") return null;

            return (
              <label className="production-order-booking-field" key={field}>
                {metadata.label}
                {field === "printing" ? (
                  <select
                    onChange={(event) => {
                      const printing = event.currentTarget.value;
                      setDetails((current) => ({
                        ...current,
                        printing,
                        ...(printing === "Printed"
                          ? {}
                          : {
                              printMethod: "",
                              printColor: "",
                              inkType: "",
                              artwork: "",
                              artworkRef: "",
                              plateRef: "",
                              printArea: "",
                              registration: "",
                              registrationTolerance: "",
                              printPosition: "",
                              printInstructions: "",
                            }),
                      }));
                    }}
                    required
                    value={details.printing}
                  >
                    <option value="">Select plain or printed</option>
                    <option value="Plain">Plain</option>
                    <option value="Printed">Printed</option>
                  </select>
                ) : metadata.multiline ? (
                  <textarea
                    maxLength={metadata.maxLength}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setDetails((current) => ({
                        ...current,
                        [field]: value,
                      }));
                    }}
                    placeholder={
                      field === "printColor"
                        ? "One colour per line (e.g. Red, Black)"
                        : undefined
                    }
                    required={
                      details.printing === "Printed" &&
                      (field === "printColor" || field === "printInstructions")
                    }
                    rows={field === "printColor" ? 4 : 3}
                    value={details[field]}
                  />
                ) : (
                  <input
                    maxLength={metadata.maxLength}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setDetails((current) => ({
                        ...current,
                        [field]: value,
                      }));
                    }}
                    value={details[field]}
                  />
                )}
              </label>
            );
          })}
        </div>
      )}
      {error && <p className="production-order-booking-error" role="alert">{error}</p>}
      <div className="production-order-booking-actions">
        <button className="production-table-action" disabled={isSaving} onClick={onCancel} type="button">
          Cancel
        </button>
        <button className="production-primary-button" disabled={isLoading || isSaving} type="submit">
          {isSaving ? "Saving…" : "Save print details"}
        </button>
      </div>
    </form>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProductionDashboardItem(value: unknown): value is ProductionDashboardItem {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.itemCode === "string" &&
    (value.customerId === null || typeof value.customerId === "string") &&
    typeof value.active === "boolean" &&
    typeof value.name === "string" &&
    typeof value.boxType === "string" &&
    (value.closureType === null || typeof value.closureType === "string") &&
    typeof value.topLiner === "string" &&
    typeof value.medium === "string" &&
    typeof value.bottomLiner === "string" &&
    typeof value.length === "string" &&
    typeof value.width === "string" &&
    typeof value.height === "string" &&
    (value.unit === "mm" || value.unit === "in");
}

function isProductionDashboardCustomer(value: unknown): value is ProductionDashboardCustomer {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.workspaceId === "string" &&
    typeof value.name === "string" &&
    typeof value.active === "boolean" &&
    (value.kraPin === null || typeof value.kraPin === "string") &&
    typeof value.vatExempt === "boolean" &&
    (value.contactPerson === null || typeof value.contactPerson === "string") &&
    (value.phone === null || typeof value.phone === "string") &&
    (value.email === null || typeof value.email === "string") &&
    (value.address === null || typeof value.address === "string");
}

function isProductionDashboardCustomerSummary(value: unknown): value is ProductionDashboardCustomerSummary {
  return isRecord(value) && typeof value.id === "string" && typeof value.name === "string";
}

function ProductionProductCatalog({
  workspaceId,
  customers,
  cartonTypes,
  canEdit,
  canManageStatus,
  artworkVersionFormat,
  routerRefresh,
}: {
  workspaceId: string;
  customers: ProductionDashboardCustomer[];
  cartonTypes: string[];
  canEdit: boolean;
  canManageStatus: boolean;
  artworkVersionFormat: string;
  routerRefresh: () => void;
}) {
  const [items, setItems] = useState<ProductionDashboardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [editingItem, setEditingItem] = useState<ProductionDashboardItem | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [statusChangeId, setStatusChangeId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!workspaceId) {
      queueMicrotask(() => {
        if (active) {
          setItems([]);
          setLoading(false);
          setStatus("");
        }
      });
      return () => {
        active = false;
      };
    }
    requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/items${canManageStatus ? "?includeInactive=true" : ""}`,
      { method: "GET" },
    )
      .then((result) => {
        if (!Array.isArray(result.items) || !result.items.every(isProductionDashboardItem)) {
          throw new Error("The server returned invalid product details.");
        }
        if (active) setItems(result.items);
      })
      .catch((error) => {
        if (active) {
          setStatus(error instanceof Error ? error.message : "Could not load products.");
          setItems([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, canManageStatus]);

  const toggleProductActive = async (item: ProductionDashboardItem) => {
    const active = !item.active;
    setStatus("");
    setStatusChangeId(item.id);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(item.id)}`,
        { method: "PATCH", body: JSON.stringify({ active }) },
      );
      const updatedItem = result.item;
      if (!isProductionDashboardItem(updatedItem)) {
        throw new Error("The server returned invalid product details.");
      }
      setItems((current) =>
        current.map((currentItem) => currentItem.id === item.id ? updatedItem : currentItem),
      );
      notifyToast(`${item.name} ${active ? "activated" : "deactivated"}.`);
      routerRefresh();
    } catch (error) {
      setStatus(`Could not update product status: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setStatusChangeId(null);
    }
  };

  if (isCreating || editingItem) {
    return (
      <CreateProductionItemForm
        cartonTypes={cartonTypes}
        item={editingItem ?? undefined}
        onCancel={() => {
          setIsCreating(false);
          setEditingItem(null);
        }}
        onCreated={(item) => {
          setItems((current) => {
            const nextItems = editingItem
              ? current.map((currentItem) => currentItem.id === item.id ? item : currentItem)
              : [...current, item];
            return nextItems.sort((left, right) => left.itemCode.localeCompare(right.itemCode));
          });
          setIsCreating(false);
          setEditingItem(null);
          routerRefresh();
        }}
        workspaceId={workspaceId}
        title={editingItem ? "Edit product" : "Add product"}
      />
    );
  }

  return (
    <>
      {status && <p className="production-order-booking-error" role="alert">{status}</p>}
      <label className="production-catalog-search">
        <span>Search products</span>
        <input
          onChange={(event) => setProductSearch(event.target.value)}
          placeholder="Item code, name, customer, carton or size"
          type="search"
          value={productSearch}
        />
      </label>
      {loading ? (
        <p className="production-quote-message" role="status">Loading products…</p>
      ) : (() => {
        const query = productSearch.trim().toLowerCase();
        const filteredItems = query
          ? items.filter((item) => {
            const customerName =
              customers.find((customer) => customer.id === item.customerId)?.name || "";
            const boardSpec = [item.topLiner, item.medium, item.bottomLiner]
              .filter(Boolean)
              .join("/");
            const size = `${item.length} × ${item.width} × ${item.height} ${item.unit}`;
            return [
              item.itemCode,
              item.name,
              customerName,
              item.boxType,
              item.closureType ?? "",
              boardSpec,
              size,
            ].some((value) => value.toLowerCase().includes(query));
          })
          : items;
        return filteredItems.length ? (
        <div className="production-table-scroll">
          <table className="production-jobs-table">
            <thead>
              <tr>
                <th>Item code</th>
                <th>Product</th>
                <th>Customer</th>
                <th>Carton</th>
                <th>Closure</th>
                <th>Board spec</th>
                <th>Size</th>
                <th>Artwork versions</th>
                {canManageStatus && <th>Status</th>}
                {(canEdit || canManageStatus) && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.itemCode}</strong></td>
                  <td>{item.name}</td>
                  <td>{customers.find((customer) => customer.id === item.customerId)?.name || "—"}</td>
                  <td>{item.boxType}</td>
                  <td>{item.closureType || "—"}</td>
                  <td>{[item.topLiner, item.medium, item.bottomLiner].filter(Boolean).join("/") || "—"}</td>
                  <td>{item.length} × {item.width} × {item.height} {item.unit}</td>
                  <td>
                    <ProductArtworkHistory
                      artworkVersionFormat={artworkVersionFormat}
                      itemId={item.id}
                      workspaceId={workspaceId}
                    />
                  </td>
                  {canManageStatus && (
                    <td>
                      <span className={`production-catalog-status${item.active ? " is-active" : " is-inactive"}`}>
                        {item.active ? "Active" : "Inactive"}
                      </span>
                    </td>
                  )}
                  {(canEdit || canManageStatus) && (
                    <td>
                      <div className="production-catalog-row-actions">
                        {canEdit && (
                          <button
                            className="production-text-action"
                            onClick={() => setEditingItem(item)}
                            type="button"
                          >
                            Edit
                          </button>
                        )}
                        {canManageStatus && (
                          <button
                            className="production-text-action"
                            disabled={statusChangeId === item.id}
                            onClick={() => void toggleProductActive(item)}
                            type="button"
                          >
                            {statusChangeId === item.id
                              ? "Saving…"
                              : item.active
                                ? "Deactivate"
                                : "Reactivate"}
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="production-empty-state">
          <span className="production-empty-mark" aria-hidden="true"><FiPackage /></span>
          <h3>{productSearch.trim() ? "No matching products" : "No products yet"}</h3>
          <p>
            {productSearch.trim()
              ? "Try a different item code, name, customer, carton or size."
              : "Create a product and link it to a customer."}
          </p>
        </div>
        );
      })()}
    </>
  );
}

async function requestProductionJson(
  url: string,
  options: RequestInit,
): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    cache: "no-store",
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = isRecord(result) && typeof result.error === "string"
      ? result.error
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  if (!isRecord(result)) {
    throw new Error("The server returned an invalid response.");
  }
  return result;
}

type ProductionScheduleForm = {
  jobId: string;
  operation: ProductionOperation;
  machineId: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  plannedQty: string;
  status: ProductionOperationStatus;
  notes: string;
};

function localDateTimeValue(value: Date | string = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function dateOnlyLabel(value: string): string {
  return new Date(value.slice(0, 10) + "T00:00:00.000Z").toLocaleDateString(undefined, {
    timeZone: "UTC",
  });
}

function createProductionScheduleForm(jobId: string): ProductionScheduleForm {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start);
  end.setHours(end.getHours() + 1);
  return {
    jobId,
    operation: PRODUCTION_OPERATIONS[0],
    machineId: "",
    scheduledStartAt: localDateTimeValue(start),
    scheduledEndAt: localDateTimeValue(end),
    plannedQty: "",
    status: "PLANNED",
    notes: "",
  };
}

function getScheduleBalance(
  job: ProductionDashboardJob,
  schedule?: ProductionDashboardSchedule,
): number | null {
  return getProductionOperationBalance(job.orderQty, schedule?.actualGoodQty ?? 0);
}

function isCompletedWithoutBalance(
  job: ProductionDashboardJob,
  schedule: ProductionDashboardSchedule | undefined,
): boolean {
  if (schedule?.status !== "COMPLETED") return false;
  const balance = getScheduleBalance(job, schedule);
  return balance === null || balance === 0;
}

type BulkProductionScheduleEntry = {
  jobId: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  plannedQty: string;
};

function MachineMaintenanceNotice({
  machineId,
  scheduledStartAt,
  scheduledEndAt,
  plans,
  tickets,
}: {
  machineId: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  plans: ProductionDashboardMaintenancePlan[];
  tickets: ProductionDashboardMaintenanceTicket[];
}) {
  const warnings = getProductionMachineMaintenanceWarnings(
    machineId,
    scheduledStartAt,
    scheduledEndAt,
    plans,
    tickets,
  );
  if (!warnings.length) return null;

  return (
    <div className="production-maintenance-planning-warning" role="status" aria-live="polite">
      <FiAlertTriangle aria-hidden="true" />
      <div>
        <strong>Maintenance conflict for this schedule</strong>
        <ul>{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
      </div>
    </div>
  );
}

function BulkScheduleForm({
  workspaceId,
  machines,
  jobs,
  schedules,
  maintenancePlans,
  maintenanceTickets,
  onSaved,
}: {
  workspaceId: string;
  machines: ProductionDashboardMachine[];
  jobs: ProductionDashboardJob[];
  schedules: ProductionDashboardSchedule[];
  maintenancePlans: ProductionDashboardMaintenancePlan[];
  maintenanceTickets: ProductionDashboardMaintenanceTicket[];
  onSaved: () => void;
}) {
  const [operation, setOperation] = useState<ProductionOperation>(PRODUCTION_OPERATIONS[0]);
  const [machineId, setMachineId] = useState("");
  const [entries, setEntries] = useState<BulkProductionScheduleEntry[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const availableJobs = jobs.filter((job) => {
    const existingSchedule = schedules.find(
      (schedule) => schedule.jobId === job.id && schedule.operation === operation,
    );
    if (!existingSchedule) return true;
    if (existingSchedule.status !== "COMPLETED") return false;
    const balance = getScheduleBalance(job, existingSchedule);
    return balance !== null && balance > 0;
  });
  const availableMachines = machines.filter(
    (machine) =>
      machine.workspaceId === workspaceId &&
      machine.status !== "RETIRED" &&
      isProductionMachineCompatibleWithOperation(
        machine.machineType,
        machine.workCenter,
        operation,
      ),
  );
  const entryJobIds = new Set(entries.map((entry) => entry.jobId));

  const toggleJob = (job: ProductionDashboardJob, checked: boolean) => {
    setStatus("");
    setEntries((current) => {
      if (!checked) return current.filter((entry) => entry.jobId !== job.id);
      if (current.some((entry) => entry.jobId === job.id)) return current;

      const defaults = createProductionScheduleForm(job.id);
      const completedSchedule = schedules.find(
        (schedule) =>
          schedule.jobId === job.id &&
          schedule.operation === operation &&
          schedule.status === "COMPLETED",
      );
      const balance = completedSchedule
        ? getScheduleBalance(job, completedSchedule)
        : null;
      const lastEnd = current.length
        ? new Date(current[current.length - 1].scheduledEndAt)
        : new Date(defaults.scheduledStartAt);
      const start = Number.isNaN(lastEnd.getTime())
        ? new Date(defaults.scheduledStartAt)
        : new Date(lastEnd);
      if (current.length) start.setHours(start.getHours() + 1);
      const end = new Date(start);
      end.setHours(end.getHours() + 1);
      return [...current, {
        jobId: job.id,
        scheduledStartAt: localDateTimeValue(start),
        scheduledEndAt: localDateTimeValue(end),
        plannedQty: balance !== null && balance > 0
          ? String(balance)
          : job.orderQty === null || job.orderQty < 1
            ? ""
            : String(job.orderQty),
      }];
    });
  };

  const updateEntry = (
    jobId: string,
    field: "scheduledStartAt" | "scheduledEndAt" | "plannedQty",
    value: string,
  ) => {
    setEntries((current) => current.map((entry) =>
      entry.jobId === jobId ? { ...entry, [field]: value } : entry,
    ));
  };

  const submitBulkSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    const failures: Array<{ entry: BulkProductionScheduleEntry; reason: string }> = [];
    let successCount = 0;
    try {
      for (const entry of entries) {
        try {
          await requestProductionJson(
            `/api/production/workspaces/${encodeURIComponent(workspaceId)}/operation-schedules`,
            {
              method: "POST",
              body: JSON.stringify({
                jobId: entry.jobId,
                operation,
                machineId,
                scheduledStartAt: new Date(entry.scheduledStartAt).toISOString(),
                scheduledEndAt: new Date(entry.scheduledEndAt).toISOString(),
                plannedQty: entry.plannedQty,
                status: "PLANNED",
                notes: "",
              }),
            },
          );
          successCount += 1;
        } catch (error) {
          failures.push({
            entry,
            reason: error instanceof Error ? error.message : String(error),
          });
        }
      }

      if (failures.length) {
        const failureDetails = failures.map(({ entry, reason }) => {
          const job = jobs.find((candidate) => candidate.id === entry.jobId);
          return `${job?.jobNo || "Job"}: ${reason}`;
        });
        setEntries(failures.map(({ entry }) => entry));
        setStatus(
          `${successCount} scheduled; ${failures.length} failed. ${failureDetails.join(" ")}`,
        );
        setHasError(true);
      } else {
        setEntries([]);
        notifyToast(`${successCount} ${operation} schedules created.`);
        setStatus("");
      }
      if (successCount) onSaved();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="production-planning-form" onSubmit={submitBulkSchedule}>
      <div className="production-order-booking-row">
        <label className="production-order-booking-field">
          Operation
          <select
            onChange={(event) => {
              const nextOperation = event.currentTarget.value;
              if (!isProductionOperation(nextOperation)) return;
              setOperation(nextOperation);
              const compatibleMachines = machines.filter(
                (machine) =>
                  machine.workspaceId === workspaceId &&
                  machine.status !== "RETIRED" &&
                  isProductionMachineCompatibleWithOperation(
                    machine.machineType,
                    machine.workCenter,
                    nextOperation,
                  ),
              );
              if (!compatibleMachines.some((machine) => machine.id === machineId)) {
                setMachineId("");
              }
              setEntries([]);
              setStatus("");
            }}
            value={operation}
          >
            {PRODUCTION_OPERATIONS.map((productionOperation) => (
              <option key={productionOperation} value={productionOperation}>
                {productionOperation}
              </option>
            ))}
          </select>
        </label>
        <label className="production-order-booking-field">
          Machine
          <select
            disabled={!availableMachines.length}
            onChange={(event) => setMachineId(event.currentTarget.value)}
            required
            value={machineId}
          >
            <option value="">
              {availableMachines.length
                ? "Select a machine"
                : machines.some((machine) =>
                    machine.workspaceId === workspaceId && machine.status !== "RETIRED",
                  )
                  ? "Register a compatible machine first"
                  : "Register a machine first"}
            </option>
            {availableMachines.map((machine) => (
              <option key={machine.id} value={machine.id}>
                {machine.machineNo} — {machine.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="production-bulk-job-picker">
        <legend>Select jobs to schedule</legend>
        {availableJobs.length ? (
          availableJobs.map((job) => {
            const existingSchedule = schedules.find(
              (schedule) => schedule.jobId === job.id && schedule.operation === operation,
            );
            const balance = existingSchedule?.status === "COMPLETED"
              ? getScheduleBalance(job, existingSchedule)
              : null;
            return (
            <label
              className={`production-bulk-job-option${job.flag ? " is-disabled" : ""}`}
              key={job.id}
            >
              <input
                checked={entryJobIds.has(job.id)}
                disabled={Boolean(job.flag) || isSaving}
                onChange={(event) => toggleJob(job, event.currentTarget.checked)}
                type="checkbox"
              />
              <span>
                <strong>{job.jobNo || "Unnumbered"}</strong>
                <small>{job.jobName || job.customer || "Untitled job"}</small>
                {balance !== null && balance > 0 && (
                  <small>Reschedule balance: {balance.toLocaleString("en-KE")}</small>
                )}
                {job.flag && <small>Flagged — clear the flag before scheduling</small>}
              </span>
              <span>{job.orderQty?.toLocaleString("en-KE") ?? "Quantity required"}</span>
            </label>
            );
          })
        ) : (
          <p className="production-chart-empty">
            No schedulable jobs are available for this operation.
          </p>
        )}
      </fieldset>
      {entries.length > 0 && (
        <div className="production-bulk-schedule-entries">
          <strong>Schedule details</strong>
          {entries.map((entry) => {
            const job = jobs.find((candidate) => candidate.id === entry.jobId);
            const existingCompletedSchedule = job && schedules.find(
              (candidate) =>
                candidate.jobId === job.id &&
                candidate.operation === operation &&
                candidate.status === "COMPLETED",
            );
            const balance = job && existingCompletedSchedule
              ? getScheduleBalance(job, existingCompletedSchedule)
              : null;
            return (
              <fieldset className="production-bulk-schedule-entry" key={entry.jobId}>
                <legend>{job?.jobNo || job?.jobName || "Selected job"}</legend>
                {balance !== null && balance > 0 && (
                  <p className="production-chart-empty">
                    Remaining order balance: {balance.toLocaleString("en-KE")}
                  </p>
                )}
                <div className="production-bulk-schedule-fields">
                  <label className="production-order-booking-field">
                    Start
                    <input
                      onChange={(event) => updateEntry(entry.jobId, "scheduledStartAt", event.target.value)}
                      required
                      type="datetime-local"
                      value={entry.scheduledStartAt}
                    />
                  </label>
                  <label className="production-order-booking-field">
                    End
                    <input
                      onChange={(event) => updateEntry(entry.jobId, "scheduledEndAt", event.target.value)}
                      required
                      type="datetime-local"
                      value={entry.scheduledEndAt}
                    />
                  </label>
                  <label className="production-order-booking-field">
                    Planned quantity
                    <input
                      max={balance !== null && balance > 0 ? balance : undefined}
                      min="1"
                      onChange={(event) => updateEntry(entry.jobId, "plannedQty", event.target.value)}
                      required
                      type="number"
                      value={entry.plannedQty}
                    />
                  </label>
                </div>
                <MachineMaintenanceNotice
                  machineId={machineId}
                  scheduledStartAt={entry.scheduledStartAt}
                  scheduledEndAt={entry.scheduledEndAt}
                  plans={maintenancePlans}
                  tickets={maintenanceTickets}
                />
              </fieldset>
            );
          })}
        </div>
      )}
      {status && (
        <p
          aria-live="polite"
          className={`production-bulk-schedule-status ${
            hasError ? "production-order-booking-error" : "production-order-booking-status"
          }`}
          role={hasError ? "alert" : "status"}
        >
          {status}
        </p>
      )}
      <div className="production-order-booking-actions">
        <button
          className="production-primary-button"
          disabled={isSaving || !entries.length || !availableMachines.length}
          type="submit"
        >
          {isSaving ? "Scheduling…" : `Schedule ${entries.length} jobs`}
        </button>
      </div>
    </form>
  );
}

function formatScheduleDate(value: string) {
  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

const JOB_SHEET_CORE_FIELDS = new Set([
  "jobNo",
  "jobName",
  "customer",
  "workflowStage",
  "customerPO",
  "itemCode",
  "itemId",
  "boxType",
  "length",
  "width",
  "height",
  "unit",
  "orderQty",
  "orderDate",
  "deliveryDate",
]);

const JOB_SHEET_FIELD_LABELS: Record<string, string> = {
  customerPO: "Customer PO",
  jobNo: "Job no.",
  itemCode: "Item code",
  closureType: "Closure type",
  workflowStage: "Workflow stage",
  topLiner: "Top liner",
  medium: "Medium",
  bottomLiner: "Bottom liner",
  printing: "Print status",
  printColor: "Print colours",
  printMethod: "Printing method",
  artwork: "Artwork description",
  printPosition: "Print position",
  printArea: "Print area",
  plateRef: "Plate / cylinder",
  artworkRef: "Artwork reference",
  inkType: "Ink type",
  registrationTolerance: "Registration tolerance",
  registration: "Registration",
  printInstructions: "Print instructions",
  boardGsm: "Nominal board weight",
  bwadd: "B/W add",
  bct: "BCT",
  slotWidth: "Slot width",
  jointType: "Joint type",
  stitches: "Stitches",
  stitchPosition: "Stitch position",
  boxSquareness: "Box squareness",
  pcsPerBundle: "Pieces per bundle",
  packAs: "Pack as",
  strapping: "Strapping",
  palletSize: "Pallet size",
  pcsPerPallet: "Pieces per pallet",
  qcApproved: "QC approved",
  dispatchBy: "Dispatched by",
  deliveryWindow: "Delivery window",
  deliveryAddress: "Delivery address",
  deliveryContact: "Delivery contact",
  specialInstructions: "Special instructions",
};

const JOB_SHEET_FIELD_SECTIONS: Record<
  string,
  "board" | "printing" | "converting" | "quality" | "packing" | "dispatch"
> = {
  topLiner: "board",
  medium: "board",
  bottomLiner: "board",
  boardGsm: "board",
  bwadd: "board",
  bct: "quality",
  printColor: "printing",
  printing: "printing",
  artwork: "printing",
  printMethod: "printing",
  printPosition: "printing",
  printArea: "printing",
  plateRef: "printing",
  artworkRef: "printing",
  inkType: "printing",
  registrationTolerance: "printing",
  registration: "printing",
  printInstructions: "printing",
  slotWidth: "converting",
  closureType: "converting",
  jointType: "converting",
  stitches: "converting",
  stitchPosition: "converting",
  boxSquareness: "converting",
  qcApproved: "quality",
  sizeTolerance: "quality",
  sampling: "quality",
  printCheck: "quality",
  jointCheck: "quality",
  packAs: "packing",
  pcsPerBundle: "packing",
  strapping: "packing",
  palletSize: "packing",
  pcsPerPallet: "packing",
  dispatchBy: "dispatch",
  deliveryWindow: "dispatch",
  deliveryAddress: "dispatch",
  deliveryContact: "dispatch",
};

function formatJobSheetFieldLabel(key: string) {
  return JOB_SHEET_FIELD_LABELS[key] ??
    key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}

function normalizeJobPrintStatus(value: unknown): string {
  if (typeof value !== "string") return "";
  const status = value.trim();
  const normalized = status.toLowerCase();
  if (normalized === "plain" || normalized === "no" || normalized === "none" || normalized === "unprinted") {
    return "Plain";
  }
  if (normalized === "printed" || normalized === "yes") return "Printed";
  return status;
}

function formatJobSheetValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.map(formatJobSheetValue).filter(Boolean).join("; ");
  }
  if (isRecord(value)) {
    return Object.entries(value)
      .map(([key, item]) => {
        const formatted = formatJobSheetValue(item);
        return formatted ? `${formatJobSheetFieldLabel(key)}: ${formatted}` : "";
      })
      .filter(Boolean)
      .join("; ");
  }
  return "";
}

function isProductionDashboardNotification(value: unknown): value is ProductionDashboardNotification {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.jobId === "string" &&
    typeof value.jobNo === "string" &&
    typeof value.title === "string" &&
    typeof value.message === "string" &&
    typeof value.href === "string" &&
    value.href.startsWith("/production/admin?jobId=") &&
    (typeof value.readAt === "string" || value.readAt === null) &&
    typeof value.createdAt === "string";
}

function decodeVapidPublicKey(encodedKey: string): ArrayBuffer {
  const paddedKey = encodedKey + "=".repeat((4 - encodedKey.length % 4) % 4);
  const base64Key = paddedKey.replace(/-/g, "+").replace(/_/g, "/");
  const rawKey = window.atob(base64Key);
  const keyBytes = new Uint8Array(rawKey.length);
  for (let index = 0; index < rawKey.length; index += 1) {
    keyBytes[index] = rawKey.charCodeAt(index);
  }
  return keyBytes.buffer;
}

function ProductionNotificationBell() {
  const [notifications, setNotifications] = useState<ProductionDashboardNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [isPushEnabled, setIsPushEnabled] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const hasLoadedNotifications = useRef(false);
  const knownNotificationIds = useRef(new Set<string>());
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  const isPushSupported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    typeof Notification !== "undefined";

  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch("/api/production/notifications", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load notifications.");
      const result: unknown = await response.json();
      if (!isRecord(result) || !Array.isArray(result.notifications)) {
        throw new Error("The server returned invalid notifications.");
      }
      const nextNotifications = result.notifications.filter(isProductionDashboardNotification);
      if (hasLoadedNotifications.current) {
        nextNotifications
          .filter((notification) =>
            !notification.readAt && !knownNotificationIds.current.has(notification.id),
          )
          .forEach((notification) => {
            notifyToast(`${notification.title}: ${notification.message}`, "info");
          });
      }
      nextNotifications.forEach((notification) => knownNotificationIds.current.add(notification.id));
      hasLoadedNotifications.current = true;
      setNotifications(nextNotifications);
      setUnreadCount(
        typeof result.unreadCount === "number"
          ? result.unreadCount
          : nextNotifications.filter((notification) => !notification.readAt).length,
      );
      setLoadError("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load notifications.");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadNotifications);
    const handleFocus = () => void loadNotifications();
    const refreshTimer = window.setInterval(handleFocus, 60_000);
    window.addEventListener("focus", handleFocus);

    let active = true;
    if (isPushSupported) {
      void navigator.serviceWorker.register("/service-worker.js")
        .then((registration) => registration.pushManager.getSubscription())
        .then((subscription) => {
          if (active) setIsPushEnabled(Boolean(subscription));
        })
        .catch((error: unknown) => {
          if (active) {
            notifyToast(
              error instanceof Error ? error.message : "Could not prepare browser push.",
              "error",
            );
          }
        });
    }

    return () => {
      active = false;
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", handleFocus);
    };
  }, [isPushSupported, loadNotifications]);

  const enablePush = async () => {
    setIsBusy(true);
    try {
      if (!vapidPublicKey) {
        throw new Error("Browser push is not configured. Add the VAPID keys to the deployment environment.");
      }
      if (!isPushSupported) throw new Error("This browser does not support push notifications.");
      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Browser notification permission was not granted.");
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription() ??
        await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: decodeVapidPublicKey(vapidPublicKey),
        });
      const response = await fetch("/api/production/notifications/push-subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!response.ok) throw new Error("Could not save this browser's push subscription.");

      setIsPushEnabled(true);
      notifyToast("Browser push notifications are enabled on this device.");
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Could not enable browser push.", "error");
    } finally {
      setIsBusy(false);
    }
  };

  const disablePush = async () => {
    setIsBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const response = await fetch("/api/production/notifications/push-subscriptions", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        if (!response.ok) throw new Error("Could not remove this browser's push subscription.");
        await subscription.unsubscribe();
      }
      setIsPushEnabled(false);
      notifyToast("Browser push notifications are disabled on this device.", "info");
    } catch (error) {
      notifyToast(error instanceof Error ? error.message : "Could not disable browser push.", "error");
    } finally {
      setIsBusy(false);
    }
  };

  const markRead = async (notificationId: string) => {
    try {
      const response = await fetch("/api/production/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });
      if (!response.ok) throw new Error("Could not mark this notification as read.");
      setNotifications((current) => current.map((notification) =>
        notification.id === notificationId
          ? { ...notification, readAt: new Date().toISOString() }
          : notification,
      ));
      setUnreadCount((current) => Math.max(0, current - 1));
      notifyToast("Notification marked as read.", "success");
    } catch (error) {
      notifyToast(
        error instanceof Error ? error.message : "Could not update this notification.",
        "error",
      );
    }
  };

  return (
    <div className="production-notification-container">
      <button
        aria-controls="production-notification-panel"
        aria-expanded={isOpen}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        className="production-notification-button"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <FiBell aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="production-notification-count">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {isOpen && (
        <section
          aria-label="Production notifications"
          className="production-notification-panel"
          id="production-notification-panel"
        >
          <div className="production-notification-heading">
            <div>
              <strong>Notifications</strong>
              <small>{unreadCount} unread</small>
            </div>
            <button
              aria-label="Close notifications"
              className="production-notification-close"
              onClick={() => setIsOpen(false)}
              type="button"
            >
              <FiX aria-hidden="true" />
            </button>
          </div>
          {!vapidPublicKey && (
            <p className="production-notification-hint">
              Browser push needs VAPID keys configured. In-app notifications are still available.
            </p>
          )}
          {!isPushSupported && (
            <p className="production-notification-hint">
              This browser does not support push notifications. In-app notifications are still available.
            </p>
          )}
          {isPushSupported && vapidPublicKey && (
            <button
              className="production-notification-push-toggle"
              disabled={isBusy}
              onClick={() => void (isPushEnabled ? disablePush() : enablePush())}
              type="button"
            >
              {isBusy
                ? "Updating…"
                : isPushEnabled
                  ? "Turn off browser push"
                  : "Enable browser push"}
            </button>
          )}
          {loadError && <p className="production-order-booking-error" role="alert">{loadError}</p>}
          {notifications.length ? (
            <ul className="production-notification-list">
              {notifications.map((notification) => (
                <li className={notification.readAt ? "" : "is-unread"} key={notification.id}>
                  <a href={notification.href}>
                    <strong>{notification.title}</strong>
                    <span>{notification.message}</span>
                    <small>{new Date(notification.createdAt).toLocaleString("en-KE")}</small>
                  </a>
                  {!notification.readAt && (
                    <button
                      aria-label={`Mark job ${notification.jobNo} notification as read`}
                      className="production-notification-mark-read"
                      onClick={() => void markRead(notification.id)}
                      type="button"
                    >
                      Mark read
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="production-notification-empty">No notifications yet.</p>
          )}
        </section>
      )}
    </div>
  );
}

function PlanningBoard({
  workspaces,
  jobs,
  machines,
  schedules,
  maintenancePlans,
  maintenanceTickets,
  preferredWorkspaceId,
  canEdit,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  jobs: ProductionDashboardJob[];
  machines: ProductionDashboardMachine[];
  schedules: ProductionDashboardSchedule[];
  maintenancePlans: ProductionDashboardMaintenancePlan[];
  maintenanceTickets: ProductionDashboardMaintenanceTicket[];
  preferredWorkspaceId: string;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const productionWorkspaces = workspaces.filter(
    (workspace) => canViewProductionPlanning(workspace.role),
  );
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const [schedulingMode, setSchedulingMode] = useState<"single" | "bulk">("single");
  const workspaceJobs = jobs.filter((job) => job.workspaceId === workspaceId);
  const workspaceMachines = machines.filter(
    (machine) => machine.workspaceId === workspaceId && machine.status !== "RETIRED",
  );
  const workspaceMaintenancePlans = maintenancePlans.filter(
    (plan) => plan.workspaceId === workspaceId,
  );
  const workspaceMaintenanceTickets = maintenanceTickets.filter(
    (ticket) => ticket.workspaceId === workspaceId,
  );
  const workspaceSchedules = schedules
    .filter((schedule) => schedule.workspaceId === workspaceId)
    .sort((left, right) => left.scheduledStartAt.localeCompare(right.scheduledStartAt));
  const scheduleFor = (jobId: string, operation: ProductionOperation) =>
    workspaceSchedules.find(
      (schedule) => schedule.jobId === jobId && schedule.operation === operation,
    );
  const schedulableJobFor = (operation: ProductionOperation, preferredJobId?: string) => {
    const preferredJob = workspaceJobs.find((job) => job.id === preferredJobId);
    if (
      preferredJob &&
      !isCompletedWithoutBalance(preferredJob, scheduleFor(preferredJob.id, operation))
    ) {
      return preferredJob;
    }
    return workspaceJobs.find((job) =>
      !isCompletedWithoutBalance(job, scheduleFor(job.id, operation)),
    );
  };
  const initialJob = schedulableJobFor(PRODUCTION_OPERATIONS[0]);
  const initialSchedule = initialJob
    ? scheduleFor(initialJob.id, PRODUCTION_OPERATIONS[0])
    : undefined;
  const initialBalance = initialJob && initialSchedule?.status === "COMPLETED"
    ? getScheduleBalance(initialJob, initialSchedule)
    : null;
  const [form, setForm] = useState(() => ({
    ...createProductionScheduleForm(initialJob?.id ?? ""),
    plannedQty: initialBalance !== null && initialBalance > 0
      ? String(initialBalance)
      : "",
  }));
  const availableMachines = workspaceMachines.filter((machine) =>
    isProductionMachineCompatibleWithOperation(
      machine.machineType,
      machine.workCenter,
      form.operation,
    ),
  );
  const [editingScheduleId, setEditingScheduleId] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const selectedJob = workspaceJobs.find((job) => job.id === form.jobId);
  const selectedSchedule = selectedJob
    ? scheduleFor(selectedJob.id, form.operation)
    : undefined;
  const selectedBalance = selectedJob
    ? getScheduleBalance(selectedJob, selectedSchedule)
    : null;

  const updateWorkspace = (nextWorkspaceId: string) => {
    const nextJobs = jobs.filter((job) => job.workspaceId === nextWorkspaceId);
    const nextSchedules = schedules.filter(
      (schedule) => schedule.workspaceId === nextWorkspaceId,
    );
    const nextJob = nextJobs.find((job) => {
      const schedule = nextSchedules.find(
        (entry) => entry.jobId === job.id && entry.operation === PRODUCTION_OPERATIONS[0],
      );
      return !isCompletedWithoutBalance(job, schedule);
    });
    const nextSchedule = nextJob && nextSchedules.find(
      (schedule) =>
        schedule.jobId === nextJob.id &&
        schedule.operation === PRODUCTION_OPERATIONS[0],
    );
    const nextBalance = nextJob && nextSchedule?.status === "COMPLETED"
      ? getScheduleBalance(nextJob, nextSchedule)
      : null;
    setWorkspaceId(nextWorkspaceId);
    setForm({
      ...createProductionScheduleForm(nextJob?.id ?? ""),
      plannedQty: nextBalance !== null && nextBalance > 0
        ? String(nextBalance)
        : "",
    });
    setEditingScheduleId("");
    setStatus("");
  };

  const editSchedule = (schedule: ProductionDashboardSchedule) => {
    const job = jobs.find((candidate) => candidate.id === schedule.jobId);
    const compatibleMachine = workspaceMachines.find((machine) =>
      machine.id === schedule.machineId &&
      isProductionMachineCompatibleWithOperation(
        machine.machineType,
        machine.workCenter,
        schedule.operation,
      ),
    );
    const balance = job ? getScheduleBalance(job, schedule) : null;
    const isReschedulingBalance =
      schedule.status === "COMPLETED" && balance !== null && balance > 0;
    setWorkspaceId(schedule.workspaceId);
    setForm({
      jobId: schedule.jobId,
      operation: schedule.operation,
      machineId: compatibleMachine ? schedule.machineId ?? "" : "",
      scheduledStartAt: localDateTimeValue(new Date(schedule.scheduledStartAt)),
      scheduledEndAt: localDateTimeValue(new Date(schedule.scheduledEndAt)),
      plannedQty: isReschedulingBalance ? String(balance) : String(schedule.plannedQty),
      status: isReschedulingBalance ? "PLANNED" : schedule.status,
      notes: schedule.notes,
    });
    setEditingScheduleId(schedule.id);
    setStatus("");
  };

  const submitSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/operation-schedules`,
        {
          method: "POST",
          body: JSON.stringify({
            ...form,
            scheduledStartAt: new Date(form.scheduledStartAt).toISOString(),
            scheduledEndAt: new Date(form.scheduledEndAt).toISOString(),
          }),
        },
      );
      if (!isRecord(response.schedule)) {
        throw new Error("The server returned an invalid operation schedule.");
      }
      notifyToast("Production schedule saved.");
      setForm(createProductionScheduleForm(
        schedulableJobFor(form.operation)?.id ?? "",
      ));
      setEditingScheduleId("");
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">CAPACITY & SEQUENCING</span>
            <h2>{!canEdit ? "Scheduled operations" : editingScheduleId ? "Update operation schedule" : "Schedule a job operation"}</h2>
          </div>
          <div className="production-planning-mode-actions">
            <span className="production-panel-total">{workspaceJobs.length} jobs in workspace</span>
            {canEdit && <button
              aria-pressed={schedulingMode === "single"}
              className="production-text-action"
              onClick={() => setSchedulingMode("single")}
              type="button"
            >
              Single
            </button>}
            {canEdit && <button
              aria-pressed={schedulingMode === "bulk"}
              className="production-text-action"
              disabled={Boolean(editingScheduleId)}
              onClick={() => setSchedulingMode("bulk")}
              type="button"
            >
              Bulk
            </button>}
          </div>
        </div>
        {canEdit ? schedulingMode === "bulk" ? (
          <BulkScheduleForm
            key={workspaceId}
            jobs={workspaceJobs}
            machines={machines}
            maintenancePlans={workspaceMaintenancePlans}
            maintenanceTickets={workspaceMaintenanceTickets}
            onSaved={onSaved}
            workspaceId={workspaceId}
            schedules={workspaceSchedules}
          />
        ) : (
        <form className="production-planning-form" onSubmit={submitSchedule}>
          {productionWorkspaces.length > 1 && (
            <label className="production-order-booking-field">
              Production workspace
              <select
                onChange={(event) => updateWorkspace(event.target.value)}
                value={workspaceId}
              >
                {productionWorkspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Job sheet
              <select
                disabled={Boolean(editingScheduleId)}
                onChange={(event) => {
                  const jobId = event.target.value;
                  const job = workspaceJobs.find((candidate) => candidate.id === jobId);
                  const schedule = job ? scheduleFor(job.id, form.operation) : undefined;
                  const balance = job && schedule?.status === "COMPLETED"
                    ? getScheduleBalance(job, schedule)
                    : null;
                  setForm((current) => ({
                    ...current,
                    jobId,
                    plannedQty: balance !== null && balance > 0
                      ? String(balance)
                      : current.plannedQty,
                  }));
                }}
                required
                value={form.jobId}
              >
                <option value="">Select a job</option>
                {workspaceJobs.map((job) => {
                  const schedule = scheduleFor(job.id, form.operation);
                  const balance = schedule?.status === "COMPLETED"
                    ? getScheduleBalance(job, schedule)
                    : null;
                  const completedWithoutBalance = isCompletedWithoutBalance(job, schedule);
                  return (
                    <option disabled={completedWithoutBalance} key={job.id} value={job.id}>
                      {job.jobNo || "Unnumbered"} — {job.jobName || job.customer || "Untitled job"}
                      {schedule?.status === "COMPLETED"
                        ? balance !== null && balance > 0
                          ? ` — Balance ${balance.toLocaleString("en-KE")}`
                          : " — Complete"
                        : ""}
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="production-order-booking-field">
              Operation
              <select
                disabled={Boolean(editingScheduleId)}
                onChange={(event) => {
                  const operation = event.currentTarget.value;
                  if (isProductionOperation(operation)) {
                    const job = schedulableJobFor(operation, form.jobId);
                    const schedule = job ? scheduleFor(job.id, operation) : undefined;
                    const balance = job && schedule?.status === "COMPLETED"
                      ? getScheduleBalance(job, schedule)
                      : null;
                    setForm((current) => ({
                      ...current,
                      operation,
                      jobId: job?.id ?? "",
                      machineId: workspaceMachines.some((machine) =>
                        machine.id === current.machineId &&
                        isProductionMachineCompatibleWithOperation(
                          machine.machineType,
                          machine.workCenter,
                          operation,
                        ),
                      )
                        ? current.machineId
                        : "",
                      plannedQty: balance !== null && balance > 0
                        ? String(balance)
                        : current.plannedQty,
                    }));
                  }
                }}
                value={form.operation}
              >
                {PRODUCTION_OPERATIONS.map((operation) => (
                  <option key={operation} value={operation}>{operation}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Machine
              <select
                disabled={!availableMachines.length}
                onChange={(event) => {
                  const machineId = event.currentTarget.value;
                  setForm((current) => ({ ...current, machineId }));
                }}
                required
                value={form.machineId}
              >
                <option value="">
                  {availableMachines.length
                    ? "Select a machine"
                    : workspaceMachines.length
                      ? "Register a compatible machine first"
                      : "Register a machine first"}
                </option>
                {availableMachines.map((machine) => (
                  <option key={machine.id} value={machine.id}>
                    {machine.machineNo} — {machine.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              Planned quantity
              {selectedBalance !== null && selectedBalance > 0 && (
                <small>Remaining order balance: {selectedBalance.toLocaleString("en-KE")}</small>
              )}
              <input
                max={selectedBalance !== null && selectedBalance > 0
                  ? selectedBalance
                  : undefined}
                min="1"
                onChange={(event) => setForm((current) => ({ ...current, plannedQty: event.target.value }))}
                required
                type="number"
                value={form.plannedQty}
              />
            </label>
          </div>
          <MachineMaintenanceNotice
            machineId={form.machineId}
            scheduledStartAt={form.scheduledStartAt}
            scheduledEndAt={form.scheduledEndAt}
            plans={workspaceMaintenancePlans}
            tickets={workspaceMaintenanceTickets}
          />
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Start
              <input
                onChange={(event) => setForm((current) => ({ ...current, scheduledStartAt: event.target.value }))}
                required
                type="datetime-local"
                value={form.scheduledStartAt}
              />
            </label>
            <label className="production-order-booking-field">
              End
              <input
                onChange={(event) => setForm((current) => ({ ...current, scheduledEndAt: event.target.value }))}
                required
                type="datetime-local"
                value={form.scheduledEndAt}
              />
            </label>
          </div>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Status
              <select
                disabled={form.status === "COMPLETED"}
                onChange={(event) => {
                  const status = event.currentTarget.value;
                  if (isProductionOperationStatus(status)) {
                    setForm((current) => ({ ...current, status }));
                  }
                }}
                value={form.status}
              >
                {PRODUCTION_OPERATION_STATUSES
                  .filter((operationStatus) =>
                    operationStatus !== "COMPLETED" || form.status === "COMPLETED",
                  )
                  .map((operationStatus) => (
                  <option key={operationStatus} value={operationStatus}>
                    {operationStatus.replaceAll("_", " ")}
                  </option>
                  ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              Notes
              <input
                maxLength={500}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                value={form.notes}
              />
            </label>
          </div>
          {status && (
            <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>
              {status}
            </p>
          )}
          {!workspaceJobs.length && (
            <p className="production-chart-empty">Create or book a job in this production workspace before scheduling an operation.</p>
          )}
          <div className="production-order-booking-actions">
            <button
              className="production-primary-button"
              disabled={isSaving || !workspaceJobs.length || !availableMachines.length}
              type="submit"
            >
              {isSaving ? "Saving…" : editingScheduleId ? "Update schedule" : "Schedule operation"}
            </button>
            {editingScheduleId && (
              <button
                className="production-text-action"
                onClick={() => {
                  setForm(createProductionScheduleForm(
                    schedulableJobFor(form.operation)?.id ?? "",
                  ));
                  setEditingScheduleId("");
                  setStatus("");
                }}
                type="button"
              >
                Cancel edit
              </button>
            )}
          </div>
        </form>
        ) : (
          <p className="production-chart-empty">
            Read-only planning access. You can review scheduled operations and machine capacity.
          </p>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">MACHINE LOAD</span>
            <h2>Scheduled operations</h2>
          </div>
          <span className="production-panel-total">{workspaceSchedules.length} operations</span>
        </div>
        {workspaceSchedules.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table production-schedule-table">
              <thead>
                <tr>
                  <th scope="col">Job sheet</th>
                  {productionWorkspaces.length > 1 && <th scope="col">Workspace</th>}
                  <th scope="col">Operation</th>
                  <th scope="col">Machine</th>
                  <th scope="col">Start</th>
                  <th scope="col">End</th>
                  <th scope="col">Planned qty</th>
                  <th scope="col">Status</th>
                  <th scope="col">Notes</th>
                  {canEdit && <th scope="col"><span className="sr-only">Action</span></th>}
                </tr>
              </thead>
              <tbody>
                {workspaceSchedules.map((schedule) => {
                  const job = jobs.find((candidate) => candidate.id === schedule.jobId);
                  const balance = job ? getScheduleBalance(job, schedule) : null;
                  const completedWithoutBalance = !job ||
                    isCompletedWithoutBalance(job, schedule);
                  return (
                  <tr key={schedule.id}>
                    <td>
                      <strong>{schedule.jobNo || "—"}</strong>
                      <small className="production-schedule-job-name">{schedule.jobName || schedule.customer}</small>
                    </td>
                    {productionWorkspaces.length > 1 && <td>{schedule.workspaceName}</td>}
                    <td>{schedule.operation}</td>
                    <td>{schedule.machineLabel}</td>
                    <td>{formatScheduleDate(schedule.scheduledStartAt)}</td>
                    <td>{formatScheduleDate(schedule.scheduledEndAt)}</td>
                    <td>{schedule.plannedQty.toLocaleString("en-KE")}</td>
                    <td><span className={`production-schedule-status status-${schedule.status.toLowerCase()}`}>{schedule.status.replaceAll("_", " ")}</span></td>
                    <td className="production-schedule-notes">{schedule.notes || "—"}</td>
                    {canEdit && <td>
                      <button
                        className="production-table-action"
                        disabled={completedWithoutBalance}
                        onClick={() => editSchedule(schedule)}
                        type="button"
                      >
                        {schedule.status === "COMPLETED"
                          ? completedWithoutBalance
                            ? "Complete"
                            : `Reschedule balance (${balance?.toLocaleString("en-KE")})`
                          : "Edit"}
                      </button>
                    </td>}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiCalendar /></span>
            <h3>No operations scheduled</h3>
            <p>Schedule a job operation to see machine capacity and timing here.</p>
          </div>
        )}
      </section>
    </>
  );
}

export function MachineViewerPinGate({
  machineId,
  machineName,
  machineNo,
  workspaceId,
  onUnlocked,
}: {
  machineId: string;
  machineName: string;
  machineNo: string;
  workspaceId: string;
  onUnlocked?: () => void;
}) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitPin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(pin)) {
      setError("Enter the six-digit PIN for this machine.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/assets/${encodeURIComponent(machineId)}/viewer-pin`,
        { method: "POST", body: JSON.stringify({ pin }) },
      );
      if (result.verified !== true) {
        throw new Error("Machine PIN verification failed.");
      }
      setPin("");
      if (onUnlocked) onUnlocked();
      else router.refresh();
    } catch (submitError) {
      setPin("");
      setError(
        submitError instanceof Error ? submitError.message : "Could not verify machine PIN.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page production-station-pin-page">
      <section className="auth-content production-station-pin-content">
        <section
          aria-labelledby="production-station-pin-title"
          className="auth-card production-station-pin-card"
        >
          <div className="auth-card-top">
            <span aria-hidden="true" className="production-station-pin-lock">
              <svg fill="none" viewBox="0 0 24 24">
                <rect height="10" rx="2" width="16" x="4" y="10" />
                <path d="M8 10V7a4 4 0 1 1 8 0v3" />
              </svg>
            </span>
            <div className="eyebrow"><span /> PRODUCTION ACCESS</div>
            <h1 id="production-station-pin-title">Station sign in</h1>
            <p>Enter the six-digit PIN to continue.</p>
          </div>
          <div className="production-station-pin-machine">
            <span>Machine</span>
            <strong>{machineName}</strong>
            <small>{machineNo}</small>
          </div>
          <form className="production-station-pin-form" onSubmit={submitPin}>
            <label>
              <span>Six-digit PIN</span>
              <input
                aria-label="Six-digit machine PIN"
                autoComplete="off"
                autoFocus
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => {
                  setPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 6));
                  setError("");
                }}
                pattern="[0-9]{6}"
                type="password"
                value={pin}
              />
            </label>
            <div aria-label="On-screen PIN keypad" className="production-station-pin-keypad" role="group">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  disabled={isSubmitting || pin.length >= 6}
                  key={digit}
                  onClick={() => {
                    setPin((current) => `${current}${digit}`.slice(0, 6));
                    setError("");
                  }}
                  type="button"
                >
                  {digit}
                </button>
              ))}
              <button
                aria-label="Backspace"
                className="is-backspace"
                disabled={isSubmitting || !pin}
                onClick={() => {
                  setPin((current) => current.slice(0, -1));
                  setError("");
                }}
                type="button"
              >
                ⌫
              </button>
              <button
                disabled={isSubmitting || pin.length >= 6}
                onClick={() => {
                  setPin((current) => `${current}0`.slice(0, 6));
                  setError("");
                }}
                type="button"
              >
                0
              </button>
              <button className="is-unlock" disabled={isSubmitting || pin.length !== 6} type="submit">
                {isSubmitting ? "Checking…" : "Unlock"}
              </button>
            </div>
            {error && <p aria-live="polite" className="production-station-pin-error" role="alert">{error}</p>}
          </form>
        </section>
      </section>
      <footer className="production-station-pin-footer">
        Powered by <strong>PackStudio</strong>
      </footer>
    </main>
  );
}

function MachinePerformanceDashboard({
  machines,
  schedules,
  analysisDays: availableAnalysisDays,
  stoppages,
  runTotals,
}: {
  machines: ProductionDashboardMachine[];
  schedules: ProductionDashboardSchedule[];
  analysisDays: string[];
  stoppages: ProductionDashboardStationStoppage[];
  runTotals: ProductionDashboardStationRunTotal[];
}) {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(7);
  const analysisDays = availableAnalysisDays.slice(-rangeDays);
  const formatCount = (value: number) => value.toLocaleString("en-KE");
  const formatHours = (minutes: number) =>
    `${(minutes / 60).toLocaleString("en-KE", { maximumFractionDigits: 1 })} h`;
  const formatRate = (value: number | null) =>
    value === null
      ? "—"
      : `${(value * 100).toLocaleString("en-KE", { maximumFractionDigits: 1 })}%`;
  const formatDay = (day: string, weekday = false) =>
    new Date(`${day}T00:00:00.000Z`).toLocaleDateString("en-KE", {
      timeZone: "UTC",
      ...(weekday
        ? { weekday: "short" as const, day: "numeric" as const }
        : { day: "numeric" as const, month: "short" as const }),
    });
  const formatScheduleDateTime = (value: string) =>
    new Intl.DateTimeFormat("en-KE", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Africa/Nairobi",
    }).format(new Date(value));
  const operatingMachines = machines.filter((machine) => machine.status !== "RETIRED");
  const operatingMachineIds = new Set(operatingMachines.map((machine) => machine.id));
  const analysisDaySet = new Set(analysisDays);
  const visibleStoppages = stoppages.filter((ticket) =>
    operatingMachineIds.has(ticket.machineId) &&
    analysisDaySet.has(ticket.openedAt.slice(0, 10)),
  );
  const downtimeByDay = new Map<string, number>();
  const downtimeByMachineDay = new Map<string, number>();
  const downtimeByCause = new Map<string, { minutes: number; ticketCount: number }>();
  let totalDowntimeMinutes = 0;
  for (const ticket of visibleStoppages) {
    const day = ticket.openedAt.slice(0, 10);
    const machineDay = `${ticket.machineId}|${day}`;
    totalDowntimeMinutes += ticket.downtimeMinutes;
    downtimeByDay.set(
      day,
      (downtimeByDay.get(day) ?? 0) + ticket.downtimeMinutes,
    );
    downtimeByMachineDay.set(
      machineDay,
      (downtimeByMachineDay.get(machineDay) ?? 0) + ticket.downtimeMinutes,
    );
    const causeTotal = downtimeByCause.get(ticket.cause) ?? {
      minutes: 0,
      ticketCount: 0,
    };
    causeTotal.minutes += ticket.downtimeMinutes;
    causeTotal.ticketCount += 1;
    downtimeByCause.set(ticket.cause, causeTotal);
  }
  const dailyDowntime = analysisDays.map((day) => ({
    day,
    minutes: downtimeByDay.get(day) ?? 0,
  }));
  const averageDailyDowntime = analysisDays.length
    ? totalDowntimeMinutes / analysisDays.length
    : 0;
  const maxDailyDowntime = Math.max(1, ...dailyDowntime.map((day) => day.minutes));
  const plannedTimeMinutes = operatingMachines.length * 22 * 60 * analysisDays.length;
  const availability = plannedTimeMinutes
    ? Math.max(0, (plannedTimeMinutes - totalDowntimeMinutes) / plannedTimeMinutes)
    : null;
  const analysisSchedules = schedules.filter((schedule) =>
    schedule.machineId &&
    operatingMachineIds.has(schedule.machineId) &&
    analysisDaySet.has(schedule.scheduledStartAt.slice(0, 10)),
  );
  const runTotalsByScheduleId = new Map(
    runTotals.map((total) => [total.scheduleId, total]),
  );
  const plannedQty = analysisSchedules.reduce((total, schedule) => total + schedule.plannedQty, 0);
  const goodQty = analysisSchedules.reduce(
    (total, schedule) => total + (runTotalsByScheduleId.get(schedule.id)?.goodQty ?? 0),
    0,
  );
  const rejectedQty = analysisSchedules.reduce(
    (total, schedule) => total + (runTotalsByScheduleId.get(schedule.id)?.rejectedQty ?? 0),
    0,
  );
  const totalOutputQty = goodQty + rejectedQty;
  const performance = plannedQty
    ? Math.min(totalOutputQty / plannedQty, 1)
    : null;
  const quality = totalOutputQty ? goodQty / totalOutputQty : null;
  const oee = availability !== null && performance !== null && quality !== null
    ? availability * performance * quality
    : null;
  const downtimeByCauseTotals = Array.from(downtimeByCause, ([cause, totals]) => ({
    cause,
    ...totals,
  })).sort((left, right) => right.minutes - left.minutes);
  const maxCauseDowntime = Math.max(1, ...downtimeByCauseTotals.map((cause) => cause.minutes));
  const maxHeatmapDowntime = Math.max(1, ...downtimeByMachineDay.values());
  const longestStoppages = [...visibleStoppages]
    .filter((ticket) => ticket.downtimeMinutes > 0)
    .sort((left, right) => right.downtimeMinutes - left.downtimeMinutes)
    .slice(0, 10);
  const currentMachineJobs = operatingMachines.map((machine) => ({
    machine,
    jobs: schedules
      .filter((schedule) =>
        schedule.machineId === machine.id &&
        (schedule.status === "IN_PROGRESS" || schedule.status === "ON_HOLD"),
      )
      .sort((left, right) => left.scheduledStartAt.localeCompare(right.scheduledStartAt)),
  }));
  const runningJobCount = currentMachineJobs.reduce(
    (total, entry) =>
      total + entry.jobs.filter((schedule) => schedule.status === "IN_PROGRESS").length,
    0,
  );
  const pausedJobCount = currentMachineJobs.reduce(
    (total, entry) =>
      total + entry.jobs.filter((schedule) => schedule.status === "ON_HOLD").length,
    0,
  );
  const causeLabel = (cause: string) => {
    if (cause === "BREAKDOWN") return "Breakdown · mechanical/electrical";
    if (cause === "PREVENTIVE") return "Planned maintenance";
    return /^[A-Z_]+$/.test(cause)
      ? cause.replaceAll("_", " ").toLowerCase()
      : cause;
  };

  return (
    <div className="machine-performance-dashboard">
      <section className="production-panel machine-performance-toolbar">
        <div>
          <span className="production-panel-kicker">MACHINE ANALYSIS · LAST {rangeDays} DAYS</span>
          <h2>Plant performance</h2>
          <p>
            Logged stoppages across {formatCount(operatingMachines.length)} operating machines.
            Planned time assumes 22 hours per machine per day.
          </p>
        </div>
        <label className="production-workspace-filter">
          <span>Time range</span>
          <select
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "7") setRangeDays(7);
              if (value === "30") setRangeDays(30);
              if (value === "90") setRangeDays(90);
            }}
            value={rangeDays}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </label>
      </section>

      <section
        aria-label="Overall equipment effectiveness"
        className="production-kpi-grid machine-performance-kpis"
      >
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-blue" aria-hidden="true"><FiMonitor /></span>
          <p>Availability</p>
          <strong>{formatRate(availability)}</strong>
          <small>
            {formatHours(totalDowntimeMinutes)} · {formatCount(visibleStoppages.length)} tickets
          </small>
        </article>
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-amber" aria-hidden="true"><FiActivity /></span>
          <p>Performance vs plan</p>
          <strong>{formatRate(performance)}</strong>
          <small>{formatCount(totalOutputQty)} units · {formatCount(plannedQty)} planned</small>
        </article>
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-green" aria-hidden="true"><FiPackage /></span>
          <p>Quality</p>
          <strong>{formatRate(quality)}</strong>
          <small>{formatCount(goodQty)} good · {formatCount(rejectedQty)} rejected</small>
        </article>
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-red" aria-hidden="true"><FiTool /></span>
          <p>Estimated OEE</p>
          <strong>{formatRate(oee)}</strong>
          <small>Availability × performance × quality</small>
        </article>
      </section>

      <div className="machine-performance-analysis-grid">
        <section className="production-panel machine-performance-panel">
          <div className="production-panel-heading">
            <div>
              <span className="production-panel-kicker">DOWNTIME TREND</span>
              <h2>Downtime per day</h2>
            </div>
            <span className="production-panel-total">
              {rangeDays}-day avg · {formatHours(averageDailyDowntime)}/day
            </span>
          </div>
          <div className="machine-analysis-daily-chart-scroll">
            <div
              aria-label={`Daily logged downtime in hours for each of the last ${rangeDays} days. The daily average is ${formatHours(averageDailyDowntime)}.`}
              className="machine-analysis-daily-chart"
              role="img"
              style={{
                gridTemplateColumns: `repeat(${analysisDays.length}, minmax(46px, 1fr))`,
                minWidth: `${analysisDays.length * 52}px`,
              }}
            >
              {dailyDowntime.map((day) => (
                <div className="machine-analysis-day" key={day.day}>
                  <strong>{formatHours(day.minutes)}</strong>
                  <div className="machine-analysis-day-track">
                    <span
                      style={{
                        height: `${day.minutes ? Math.max(2, (day.minutes / maxDailyDowntime) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <span>{formatDay(day.day, true)}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="machine-analysis-chart-legend">
            <span aria-hidden="true" /> Daily downtime · {rangeDays}-day average shown above
          </p>
        </section>

        <section className="production-panel machine-performance-panel">
          <div className="production-panel-heading">
            <div>
              <span className="production-panel-kicker">STOPPAGE CAUSE</span>
              <h2>Downtime by cause</h2>
            </div>
            <span className="production-panel-total">
              {formatHours(totalDowntimeMinutes)} total
            </span>
          </div>
          {downtimeByCauseTotals.length ? (
            <div className="machine-analysis-causes">
              {downtimeByCauseTotals.map(({ cause, minutes, ticketCount }) => (
                <div className="machine-analysis-cause" key={cause}>
                  <div>
                    <span>
                      {causeLabel(cause)} · {formatCount(ticketCount)} tickets
                    </span>
                    <strong>{formatHours(minutes)}</strong>
                  </div>
                  <div className="machine-analysis-cause-track">
                    <span style={{ width: `${(minutes / maxCauseDowntime) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="production-chart-empty">
              No stoppage tickets were opened in this period.
            </p>
          )}
        </section>
      </div>

      <section className="production-panel machine-performance-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">CURRENT WORK</span>
            <h2>Jobs by machine</h2>
          </div>
          <span className="production-panel-total">
            {formatCount(runningJobCount)} running · {formatCount(pausedJobCount)} paused
          </span>
        </div>
        {currentMachineJobs.length ? (
          <div className="machine-analysis-machine-grid">
            {currentMachineJobs.map(({ machine, jobs }) => (
              <article className="machine-analysis-machine-card" key={machine.id}>
                <header className="machine-analysis-machine-header">
                  <span className="machine-analysis-machine-icon" aria-hidden="true">
                    <FiMonitor />
                  </span>
                  <div className="machine-analysis-machine-title">
                    <strong>{machine.machineNo}</strong>
                    <span>{machine.name}</span>
                  </div>
                  <span
                    className={`machine-analysis-machine-state is-${machine.status.toLowerCase()}`}
                  >
                    {machine.status === "MAINTENANCE" ? "Maintenance" : "Online"}
                  </span>
                </header>
                {jobs.length ? (
                  <div className="machine-analysis-machine-jobs">
                    {jobs.map((schedule) => {
                      const attainment = schedule.plannedQty
                        ? schedule.actualGoodQty / schedule.plannedQty
                        : 0;
                      return (
                        <article className="machine-analysis-job-card" key={schedule.id}>
                          <div className="machine-analysis-job-heading">
                            <div>
                              <span className="machine-analysis-job-label">CURRENT JOB</span>
                              <h3>{schedule.jobNo || "Job"}</h3>
                              <p>{schedule.jobName}</p>
                              <small>{schedule.customer}</small>
                            </div>
                            <span
                              className={`machine-analysis-job-status ${
                                schedule.status === "IN_PROGRESS" ? "is-running" : "is-paused"
                              }`}
                            >
                              {schedule.status === "IN_PROGRESS" ? "Running" : "Paused"}
                            </span>
                          </div>
                          <div className="machine-analysis-job-details">
                            <span>{schedule.operation}</span>
                            <span>
                              {formatScheduleDateTime(schedule.scheduledStartAt)}
                              {" – "}
                              {formatScheduleDateTime(schedule.scheduledEndAt)}
                            </span>
                          </div>
                          <div className="machine-analysis-job-progress">
                            <div>
                              <span>Good output progress</span>
                              <strong>{formatRate(attainment)}</strong>
                            </div>
                            <span className="machine-analysis-job-progress-track">
                              <span style={{ width: `${Math.min(attainment * 100, 100)}%` }} />
                            </span>
                          </div>
                          <div className="machine-analysis-job-metrics">
                            <div>
                              <span>Planned</span>
                              <strong>{formatCount(schedule.plannedQty)}</strong>
                            </div>
                            <div>
                              <span>Good</span>
                              <strong>{formatCount(schedule.actualGoodQty)}</strong>
                            </div>
                            <div>
                              <span>Rejected</span>
                              <strong>{formatCount(schedule.actualRejectedQty)}</strong>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="machine-analysis-machine-empty">
                    <span>No job currently running</span>
                    <small>This machine has no active or paused schedule.</small>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="production-chart-empty">No machines are registered in this workspace.</p>
        )}
        <p className="machine-performance-note">
          Current schedules are shown regardless of the selected historical time range.
          Output values are cumulative for each scheduled job.
        </p>
      </section>

      <section className="production-panel machine-performance-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">MACHINE × DAY</span>
            <h2>Downtime heatmap</h2>
          </div>
          <span className="production-panel-total">Darker cells indicate more minutes lost</span>
        </div>
        {operatingMachines.length ? (
          <div className="machine-analysis-heatmap-scroll">
            <table
              className="machine-analysis-heatmap"
              style={{ minWidth: `${Math.max(760, 150 + analysisDays.length * 68)}px` }}
            >
              <thead>
                <tr>
                  <th>Machine</th>
                  {analysisDays.map((day) => <th key={day}>{formatDay(day)}</th>)}
                </tr>
              </thead>
              <tbody>
                {operatingMachines.map((machine) => (
                  <tr key={machine.id}>
                    <th scope="row">
                      <strong>{machine.machineNo}</strong>
                      <small>{machine.name}</small>
                    </th>
                    {analysisDays.map((day) => {
                      const minutes = downtimeByMachineDay.get(`${machine.id}|${day}`) ?? 0;
                      const intensity = minutes ? 0.12 + (minutes / maxHeatmapDowntime) * 0.78 : 0;
                      return (
                        <td
                          aria-label={`${machine.machineNo}, ${formatDay(day)}: ${formatCount(minutes)} minutes downtime`}
                          key={day}
                          style={{
                            backgroundColor: minutes
                              ? `rgba(214, 95, 80, ${intensity})`
                              : undefined,
                            color: intensity > 0.55 ? "#fff" : undefined,
                          }}
                          title={`${machine.machineNo} · ${formatDay(day)} · ${formatCount(minutes)} min`}
                        >
                          {minutes ? formatCount(minutes) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="production-chart-empty">
            No operating machines are registered in this workspace.
          </p>
        )}
      </section>

      <section className="production-panel machine-performance-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">TOP STOPPAGES</span>
            <h2>Longest stoppages in this view</h2>
          </div>
          <span className="production-panel-total">Top {formatCount(longestStoppages.length)}</span>
        </div>
        {longestStoppages.length ? (
          <div className="production-table-scroll machine-analysis-stoppages-scroll">
            <table className="production-data-table machine-analysis-stoppages">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Machine</th>
                  <th>Cause</th>
                  <th>Shift</th>
                  <th>Minutes</th>
                </tr>
              </thead>
              <tbody>
                {longestStoppages.map((ticket) => {
                  const machine = machines.find((entry) => entry.id === ticket.machineId);
                  return (
                    <tr key={ticket.id}>
                      <td>{formatDay(ticket.openedAt.slice(0, 10))}</td>
                      <td><strong>{machine?.machineNo ?? "Machine"}</strong></td>
                      <td>{causeLabel(ticket.cause)}</td>
                      <td>Not recorded</td>
                      <td>{formatCount(ticket.downtimeMinutes)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="production-chart-empty">
            No stoppages with recorded downtime in this period.
          </p>
        )}
      </section>

      <p className="machine-performance-note">
        All maintenance ticket types, including planned maintenance, count as downtime. Breakdown
        tickets are treated as mechanical/electrical faults. OEE is estimated from recorded ERP
        schedules; performance uses output versus planned quantity because ideal cycle-rate and
        machine-sensor data are not currently recorded. Shift is not available on maintenance
        tickets.
      </p>
    </div>
  );
}

function MachineStationsViewer({
  workspaces,
  machines,
  jobs,
  schedules,
  qualityInspections,
  preferredWorkspaceId,
  initialMachineName,
  initialPinVerified,
  isAdmin,
  artworkVersionFormat,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  machines: ProductionDashboardMachine[];
  jobs: ProductionDashboardJob[];
  schedules: ProductionDashboardSchedule[];
  qualityInspections: ProductionDashboardQualityInspection[];
  preferredWorkspaceId: string;
  initialMachineName: string;
  initialPinVerified: boolean;
  isAdmin: boolean;
  artworkVersionFormat: string;
  onSaved: () => void;
}) {
  const accessibleWorkspaceIds = new Set(workspaces.map((workspace) => workspace.id));
  const routeMachineSlug = normalizeProductionMachineSlug(initialMachineName);
  const routeMachine = routeMachineSlug
    ? machines.find((machine) =>
      accessibleWorkspaceIds.has(machine.workspaceId) &&
      [machine.name, machine.machineNo].some((value) =>
        normalizeProductionMachineSlug(value) === routeMachineSlug,
      ),
    )
    : undefined;
  const [workspaceId, setWorkspaceId] = useState(
    routeMachine?.workspaceId ?? preferredWorkspaceId,
  );
  const [selectedMachineId, setSelectedMachineId] = useState(routeMachine?.id ?? "");
  const [pinAuthorizedMachineId, setPinAuthorizedMachineId] = useState(
    initialPinVerified ? routeMachine?.id ?? "" : "",
  );
  const [selectedJobId, setSelectedJobId] = useState("");
  const [queueSearch, setQueueSearch] = useState("");
  const [ticketEntry, setTicketEntry] = useState("");
  const [ticketEntryMessage, setTicketEntryMessage] = useState("");
  const [ticketEntryError, setTicketEntryError] = useState(false);
  const [detailsTab, setDetailsTab] = useState<"artwork" | "details">("details");
  const [artworkResult, setArtworkResult] = useState<{
    jobId: string;
    attachments?: ProductionDashboardAttachment[];
    error?: string;
  } | null>(null);
  const workspaceMachines = machines
    .filter((machine) => machine.workspaceId === workspaceId)
    .sort((left, right) => left.machineNo.localeCompare(right.machineNo));
  const selectedMachine = workspaceMachines.find((machine) => machine.id === selectedMachineId) ??
    (initialMachineName ? null : workspaceMachines[0] ?? null);
  const stationSchedules = selectedMachine
    ? schedules
      .filter((schedule) =>
        schedule.machineId === selectedMachine.id &&
        schedule.status !== "COMPLETED",
      )
      .sort((left, right) =>
        left.scheduledStartAt.localeCompare(right.scheduledStartAt),
      )
    : [];
  const stationQueue = stationSchedules
    .map((schedule) => {
      const job = jobs.find((entry) => entry.id === schedule.jobId);
      return job ? { schedule, job } : null;
    })
    .filter((entry): entry is {
      schedule: ProductionDashboardSchedule;
      job: ProductionDashboardJob;
    } => entry !== null);
  const normalizedQueueSearch = queueSearch.trim().toLowerCase();
  const filteredQueue = stationQueue.filter(({ job }) =>
    !normalizedQueueSearch ||
    [job.jobNo, job.customer, job.jobName, job.size]
      .some((value) => value.toLowerCase().includes(normalizedQueueSearch)),
  );
  const selectedQueueEntry = filteredQueue.find(({ job }) => job.id === selectedJobId) ??
    filteredQueue[0] ??
    null;
  const selectedJobIdForArtwork = selectedQueueEntry?.job.id ?? "";
  const machinePinAuthorized = Boolean(
    selectedMachine && pinAuthorizedMachineId === selectedMachine.id,
  );
  const selectedArtworkResult = artworkResult?.jobId === selectedJobIdForArtwork
    ? artworkResult
    : null;
  const artworkAttachments = selectedArtworkResult?.attachments ?? [];
  const artworkLoading = Boolean(selectedJobIdForArtwork && !selectedArtworkResult);
  const artworkError = selectedArtworkResult?.error ?? "";
  const stationStatus = selectedMachine?.status === "MAINTENANCE"
    ? "Maintenance"
    : selectedMachine?.status === "RETIRED"
      ? "Retired"
      : stationSchedules.some((schedule) => schedule.status === "IN_PROGRESS")
        ? "Running"
        : stationSchedules.some((schedule) => schedule.status === "ON_HOLD")
          ? "Paused"
          : stationSchedules.length
            ? "Ready"
            : "Idle";
  const formatStationDateTime = (value: string) =>
    new Intl.DateTimeFormat("en-KE", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  const openTicketEntry = () => {
    if (!ticketEntry) {
      setTicketEntryMessage("Enter a ticket number using the keypad.");
      setTicketEntryError(true);
      return;
    }
    const match = stationQueue.find(({ job }) =>
      job.jobNo.replace(/\D/g, "") === ticketEntry,
    );
    if (!match) {
      setTicketEntryMessage(
        `Ticket ${ticketEntry} is not scheduled for ${selectedMachine?.machineNo ?? "this station"}.`,
      );
      setTicketEntryError(true);
      return;
    }
    setQueueSearch("");
    setSelectedJobId(match.job.id);
    setTicketEntryMessage(`Ticket ${match.job.jobNo} selected.`);
    setTicketEntryError(false);
  };

  useEffect(() => {
    let active = true;
    if (!selectedJobIdForArtwork || !machinePinAuthorized) return;
    void requestProductionJson(
      `/api/production/jobs/${encodeURIComponent(selectedJobIdForArtwork)}/artwork`,
      { method: "GET" },
    )
      .then((result) => {
        if (
          !Array.isArray(result.attachments) ||
          !result.attachments.every(isProductionDashboardAttachment)
        ) {
          throw new Error("The server returned invalid job artwork.");
        }
        if (active) {
          setArtworkResult({
            jobId: selectedJobIdForArtwork,
            attachments: result.attachments,
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setArtworkResult({
            jobId: selectedJobIdForArtwork,
            error: error instanceof Error ? error.message : "Could not load job artwork.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [machinePinAuthorized, selectedJobIdForArtwork]);

  if (selectedMachine && !machinePinAuthorized) {
    return (
      <MachineViewerPinGate
        machineId={selectedMachine.id}
        machineName={selectedMachine.name}
        machineNo={selectedMachine.machineNo}
        workspaceId={selectedMachine.workspaceId}
        onUnlocked={() => setPinAuthorizedMachineId(selectedMachine.id)}
      />
    );
  }

  return (
    <div className="production-station-viewer">
      <header className="production-panel production-station-header">
        <div>
          <span className="production-panel-kicker">MACHINE STATION</span>
          <h2>{selectedMachine?.name ?? "Machine stations"}</h2>
          {selectedMachine && <small>{selectedMachine.machineNo} · {selectedMachine.workCenter}</small>}
        </div>
        <div className="production-station-selectors">
          {!initialMachineName && workspaces.length > 1 && (
            <label className="production-workspace-filter">
              <span>Workspace</span>
              <select
                onChange={(event) => {
                  setWorkspaceId(event.target.value);
                  setSelectedMachineId("");
                  setSelectedJobId("");
                  setTicketEntry("");
                  setTicketEntryMessage("");
                  setTicketEntryError(false);
                }}
                value={workspaceId}
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
          {!initialMachineName && workspaceMachines.length > 1 && (
            <label className="production-workspace-filter">
              <span>Station</span>
              <select
                onChange={(event) => {
                  setSelectedMachineId(event.target.value);
                  setSelectedJobId("");
                  setTicketEntry("");
                  setTicketEntryMessage("");
                  setTicketEntryError(false);
                }}
                value={selectedMachine?.id ?? ""}
              >
                {workspaceMachines.map((machine) => (
                  <option key={machine.id} value={machine.id}>
                    {machine.machineNo} · {machine.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span className={`production-station-state status-${stationStatus.toLowerCase()}`}>
            {stationStatus}
          </span>
        </div>
      </header>

      <div className="production-station-layout">
        <section className="production-panel production-station-queue">
          <div className="production-panel-heading">
            <div>
              <span className="production-panel-kicker">SCHEDULED WORK</span>
              <h2>Next in queue for this machine</h2>
            </div>
            <span className="production-panel-total">{filteredQueue.length} jobs</span>
          </div>
          <section aria-label="Ticket number keypad" className="production-station-keypad">
            <div className="production-station-keypad-display">
              <div>
                <span>Ticket number</span>
                <output aria-label="Entered ticket number" aria-live="polite">
                  {ticketEntry || "—"}
                </output>
              </div>
              <button
                aria-label="Clear ticket number"
                disabled={!ticketEntry}
                onClick={() => {
                  setTicketEntry("");
                  setTicketEntryMessage("");
                  setTicketEntryError(false);
                }}
                type="button"
              >
                Clear
              </button>
            </div>
            <div aria-label="On-screen ticket keypad" className="production-station-keypad-grid" role="group">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
                <button
                  disabled={ticketEntry.length >= 12}
                  key={digit}
                  onClick={() => {
                    if (ticketEntry.length < 12) {
                      setTicketEntry((current) => `${current}${digit}`);
                      setTicketEntryMessage("");
                      setTicketEntryError(false);
                    }
                  }}
                  type="button"
                >
                  {digit}
                </button>
              ))}
              <button
                aria-label="Backspace"
                className="is-backspace"
                onClick={() => {
                  setTicketEntry((current) => current.slice(0, -1));
                  setTicketEntryMessage("");
                  setTicketEntryError(false);
                }}
                type="button"
              >
                ⌫
              </button>
              <button
                disabled={ticketEntry.length >= 12}
                onClick={() => {
                  if (ticketEntry.length < 12) {
                    setTicketEntry((current) => `${current}0`);
                    setTicketEntryMessage("");
                    setTicketEntryError(false);
                  }
                }}
                type="button"
              >
                0
              </button>
              <button
                className="is-open"
                disabled={!ticketEntry}
                onClick={openTicketEntry}
                type="button"
              >
                Open
              </button>
            </div>
            {ticketEntryMessage && (
              <p
                aria-live="polite"
                className={ticketEntryError
                  ? "production-station-keypad-message is-error"
                  : "production-station-keypad-message"}
                role={ticketEntryError ? "alert" : "status"}
              >
                {ticketEntryMessage}
              </p>
            )}
          </section>
          <label className="production-station-search">
            <span>Find a ticket</span>
            <input
              onChange={(event) => setQueueSearch(event.currentTarget.value)}
              placeholder="Ticket, customer, or job"
              type="search"
              value={queueSearch}
            />
          </label>
          {filteredQueue.length ? (
            <div className="production-station-queue-list">
              {filteredQueue.map(({ schedule, job }) => (
                <button
                  aria-pressed={selectedQueueEntry?.job.id === job.id}
                  className={`production-station-queue-item${selectedQueueEntry?.job.id === job.id ? " is-active" : ""}`}
                  key={schedule.id}
                  onClick={() => setSelectedJobId(job.id)}
                  type="button"
                >
                  <strong className="production-station-ticket">{job.jobNo || "—"}</strong>
                  <span className="production-station-queue-copy">
                    <strong>{job.customer || "Customer not set"}</strong>
                    <small>{job.jobName || "Untitled job"} · {job.size || "Size not set"}</small>
                    <small>{schedule.operation} · {formatStationDateTime(schedule.scheduledStartAt)}</small>
                  </span>
                  <span className="production-station-queue-quantity">
                    {job.orderQty?.toLocaleString("en-KE") ?? "—"}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="production-empty-state">
              <span className="production-empty-mark" aria-hidden="true"><FiBriefcase /></span>
              <h3>
                {!selectedMachine
                  ? initialMachineName
                    ? "Machine station not found"
                    : "No machine stations registered"
                  : normalizedQueueSearch
                    ? "No matching jobs"
                    : "No jobs in this station queue"}
              </h3>
              <p>
                {!selectedMachine
                  ? initialMachineName
                    ? "This viewer link does not match a machine station in your accessible workspaces."
                    : "Register a machine station to see its scheduled jobs."
                  : normalizedQueueSearch
                  ? "Try another ticket number, customer, or job name."
                  : "Jobs scheduled for this machine will appear here."}
              </p>
            </div>
          )}
        </section>

        <section className="production-panel production-station-job">
          {selectedQueueEntry ? (
            <>
              <div className="production-station-job-heading">
                <div>
                  <span className="production-panel-kicker">SELECTED JOB</span>
                  <h2><span className="production-station-ticket">{selectedQueueEntry.job.jobNo || "—"}</span> {selectedQueueEntry.job.customer}</h2>
                  <p>{selectedQueueEntry.job.jobName}</p>
                </div>
                <span className={`production-schedule-status status-${selectedQueueEntry.schedule.status.toLowerCase()}`}>
                  {selectedQueueEntry.schedule.status.replaceAll("_", " ")}
                </span>
              </div>
              <div className="production-station-job-meta">
                <span>{selectedQueueEntry.job.size || "Size not set"}</span>
                <span>{selectedQueueEntry.job.orderQty?.toLocaleString("en-KE") ?? "—"} pcs</span>
                <span>Due {selectedQueueEntry.job.deliveryDate ? formatDate(selectedQueueEntry.job.deliveryDate) : "date not set"}</span>
              </div>
              <div aria-label="Job details" className="production-station-tabs" role="group">
                <button
                  aria-pressed={detailsTab === "details"}
                  onClick={() => setDetailsTab("details")}
                  type="button"
                >
                  Job details
                </button>
                <button
                  aria-pressed={detailsTab === "artwork"}
                  onClick={() => setDetailsTab("artwork")}
                  type="button"
                >
                  Artwork
                </button>
              </div>
              <div className="production-station-detail-grid">
                <div className="production-station-job-details">
                  {detailsTab === "artwork" ? (
                    <>
                      {artworkLoading ? (
                        <p className="production-chart-empty" role="status">Loading job artwork…</p>
                      ) : artworkError ? (
                        <p className="production-station-error" role="alert">{artworkError}</p>
                      ) : artworkAttachments.length ? (
                        <ProductionJobSheetArtworkPreviews
                          artworkVersionFormat={artworkVersionFormat}
                          attachments={artworkAttachments}
                          stationView
                        />
                      ) : (
                        <div className="production-empty-state">
                          <span className="production-empty-mark" aria-hidden="true"><FiPaperclip /></span>
                          <h3>No artwork attached</h3>
                          <p>
                            {selectedQueueEntry.job.plainArtwork
                              ? "This job is marked as plain / unprinted."
                              : "Artwork files for this job will appear here when available."}
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <h3>Job details</h3>
                      <dl>
                        <div><dt>Board specification</dt><dd>{selectedQueueEntry.job.cartonSpec || "Not specified"}</dd></div>
                        <div><dt>Carton dimensions</dt><dd>{selectedQueueEntry.job.size || "Not specified"}</dd></div>
                        <div><dt>Priority</dt><dd>{selectedQueueEntry.job.priority || "Normal"}</dd></div>
                        <div><dt>Scheduled operation</dt><dd>{selectedQueueEntry.schedule.operation}</dd></div>
                        <div><dt>Order quantity</dt><dd>{selectedQueueEntry.job.orderQty?.toLocaleString("en-KE") ?? "Not specified"} pcs</dd></div>
                        <div><dt>Planned quantity</dt><dd>{selectedQueueEntry.schedule.plannedQty.toLocaleString("en-KE")} pcs</dd></div>
                        <div><dt>Delivery date</dt><dd>{selectedQueueEntry.job.deliveryDate ? formatDate(selectedQueueEntry.job.deliveryDate) : "Not set"}</dd></div>
                      </dl>
                    </>
                  )}
                </div>
              </div>
              {selectedMachine && (
                <MachineStationControls
                  isAdmin={isAdmin}
                  key={selectedQueueEntry.schedule.id}
                  job={selectedQueueEntry.job}
                  machine={selectedMachine}
                  onSaved={onSaved}
                  qualityInspections={qualityInspections}
                  schedule={selectedQueueEntry.schedule}
                  workspaceRole={workspaces.find(
                    (workspace) => workspace.id === selectedQueueEntry.job.workspaceId,
                  )?.role ?? ""}
                />
              )}
            </>
          ) : (
            <div className="production-empty-state">
              <span className="production-empty-mark" aria-hidden="true"><FiMonitor /></span>
              <h3>Select a job from the station queue</h3>
              <p>Job artwork and job details will appear here.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const MACHINE_STATION_FIRST_OFF_CHECKS: ProductionQualityCheckInput[] = [
  { checkpoint: "Print position", target: "Approved artwork", observed: "", result: "PASS" },
  { checkpoint: "Colours", target: "Approved colour sample", observed: "", result: "PASS" },
  { checkpoint: "Dimensions and slots", target: "Job specification", observed: "", result: "PASS" },
  { checkpoint: "Text and barcode", target: "Approved artwork", observed: "", result: "PASS" },
];

type MachineStationDialog = "pause" | "first-off" | "done" | null;

function MachineStationControls({
  isAdmin,
  job,
  machine,
  onSaved,
  qualityInspections,
  schedule,
  workspaceRole,
}: {
  isAdmin: boolean;
  job: ProductionDashboardJob;
  machine: ProductionDashboardMachine;
  onSaved: () => void;
  qualityInspections: ProductionDashboardQualityInspection[];
  schedule: ProductionDashboardSchedule;
  workspaceRole: string;
}) {
  const canEditSchedule = isAdmin || canEditProductionPlanning(workspaceRole);
  const canEditProduction = isAdmin || hasProductionRole(workspaceRole, "PRODUCTION");
  const [dialog, setDialog] = useState<MachineStationDialog>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const [pauseReason, setPauseReason] = useState<ProductionOperationPauseReason | "">("");
  const [pauseDetails, setPauseDetails] = useState("");
  const [firstOffChecks, setFirstOffChecks] = useState(MACHINE_STATION_FIRST_OFF_CHECKS);
  const [firstOffNotes, setFirstOffNotes] = useState("");
  const [firstOffNcrDescription, setFirstOffNcrDescription] = useState("");
  const [firstOffNcrSeverity, setFirstOffNcrSeverity] = useState<
    (typeof PRODUCTION_NONCONFORMANCE_SEVERITIES)[number]
  >("MEDIUM");
  const [firstOffResult, setFirstOffResult] = useState<"PASS" | "FAIL" | null>(null);
  const [goodQty, setGoodQty] = useState(String(schedule.plannedQty));
  const [rejectedQty, setRejectedQty] = useState("0");
  const [productionNotes, setProductionNotes] = useState("");
  const [pauseClock, setPauseClock] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isMachineAvailable = machine.status === "ACTIVE";
  const latestFirstOff = qualityInspections
    .filter((inspection) =>
      inspection.scheduleId === schedule.id &&
      inspection.inspectionType === "IN_PROCESS" &&
      inspection.notes.includes("First-off check recorded at machine station."),
    )
    .sort((left, right) => right.inspectedAt.localeCompare(left.inspectedAt))[0];
  const hasPassedFirstOff = firstOffResult
    ? firstOffResult === "PASS"
    : latestFirstOff?.result === "PASS";
  const hasFailedFirstOff = firstOffResult
    ? firstOffResult === "FAIL"
    : latestFirstOff?.result === "FAIL";
  const hasFirstOffFailures = firstOffChecks.some((check) => check.result === "FAIL");

  useEffect(() => {
    if (schedule.status !== "ON_HOLD" || !schedule.activePause) return;
    const timerId = window.setInterval(() => setPauseClock(Date.now()), 1000);
    return () => window.clearInterval(timerId);
  }, [schedule.activePause, schedule.status]);

  const formatElapsedPause = (startedAt: string) => {
    const elapsedSeconds = Math.max(
      0,
      Math.floor((pauseClock - new Date(startedAt).getTime()) / 1000),
    );
    const hours = Math.floor(elapsedSeconds / 3600);
    const minutes = Math.floor((elapsedSeconds % 3600) / 60);
    const seconds = elapsedSeconds % 60;
    return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
  };

  const pauseTimer = schedule.status === "ON_HOLD" && schedule.activePause ? (
    <div aria-label="Operation downtime timer" className="production-station-pause-timer" role="timer">
      <div>
        <strong>{schedule.activePause.reason}</strong>
        {schedule.activePause.details && <span>{schedule.activePause.details}</span>}
      </div>
      <time aria-label="Elapsed downtime" dateTime={schedule.activePause.startedAt}>
        <small>Downtime</small>
        {formatElapsedPause(schedule.activePause.startedAt)}
      </time>
    </div>
  ) : null;

  useEffect(() => {
    const dialogElement = dialogRef.current;
    if (!dialogElement) return;
    if (dialog && !dialogElement.open) dialogElement.showModal();
    if (!dialog && dialogElement.open) dialogElement.close();
  }, [dialog]);

  const updateScheduleStatus = async (
    nextStatus: ProductionOperationStatus,
    notes = schedule.notes,
    pause?: { reason: ProductionOperationPauseReason; details: string },
  ) => {
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(schedule.workspaceId)}/operation-schedules`,
        {
          method: "POST",
          body: JSON.stringify({
            jobId: schedule.jobId,
            operation: schedule.operation,
            machineId: schedule.machineId ?? machine.id,
            scheduledStartAt: schedule.scheduledStartAt,
            scheduledEndAt: schedule.scheduledEndAt,
            plannedQty: String(schedule.plannedQty),
            status: nextStatus,
            notes,
            ...(pause ? { pauseReason: pause.reason, pauseDetails: pause.details } : {}),
          }),
        },
      );
      if (!isRecord(response.schedule)) {
        throw new Error("The server returned an invalid operation schedule.");
      }
      const successMessage = nextStatus === "ON_HOLD"
        ? pause?.reason === "Breakdown"
          ? "Breakdown logged. Downtime timer started; the machine requires maintenance."
          : "Operation paused. Downtime timer started."
        : nextStatus === "IN_PROGRESS"
          ? schedule.status === "ON_HOLD"
            ? "Operation resumed. Machine is active."
            : "Operation started."
          : "Operation updated.";
      setStatus(successMessage);
      setDialog(null);
      notifyToast(successMessage);
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not update the operation.");
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const submitPause = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isProductionOperationPauseReason(pauseReason)) {
      setStatus("Select a pause reason.");
      setHasError(true);
      return;
    }
    const details = pauseDetails.trim();
    if ((pauseReason === "Other" || pauseReason === "Breakdown") && !details) {
      setStatus(pauseReason === "Breakdown"
        ? "Enter the breakdown details."
        : "Enter the pause details.");
      setHasError(true);
      return;
    }
    await updateScheduleStatus("ON_HOLD", schedule.notes, { reason: pauseReason, details });
  };

  const submitFirstOff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(schedule.workspaceId)}/quality/inspections`,
        {
          method: "POST",
          body: JSON.stringify({
            jobId: job.id,
            scheduleId: schedule.id,
            inspectionType: "IN_PROCESS",
            sampleQty: "1",
            rejectedQty: "0",
            checks: firstOffChecks,
            notes: [
              "First-off check recorded at machine station.",
              firstOffNotes.trim(),
            ].filter(Boolean).join(" "),
            ncrDescription: firstOffNcrDescription,
            ncrSeverity: firstOffNcrSeverity,
          }),
        },
      );
      if (
        !isRecord(response.inspection) ||
        (response.inspection.result !== "PASS" && response.inspection.result !== "FAIL")
      ) {
        throw new Error("The server returned an invalid first-off inspection.");
      }
      const result = response.inspection.result;
      setFirstOffResult(result);
      const nonconformanceNo = isRecord(response.nonconformance) &&
        typeof response.nonconformance.ncrNo === "string"
        ? response.nonconformance.ncrNo
        : "";
      const message = result === "PASS"
        ? "First-off check passed."
        : `First-off failed; nonconformance ${nonconformanceNo || "opened"}.`;
      setStatus(message);
      setDialog(null);
      notifyToast(message);
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save the first-off check.");
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const submitProduction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(schedule.workspaceId)}/operation-schedules/${encodeURIComponent(schedule.id)}/runs`,
        {
          method: "POST",
          body: JSON.stringify({
            goodQty,
            rejectedQty,
            notes: productionNotes,
            completeOperation: true,
          }),
        },
      );
      if (!isRecord(response.run)) {
        throw new Error("The server returned an invalid production report.");
      }
      setStatus("Operation completed and production output recorded.");
      setDialog(null);
      notifyToast("Operation completed.");
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not complete the operation.");
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const closeDialog = () => {
    if (isSaving) return;
    setDialog(null);
    setStatus("");
    setHasError(false);
  };

  if (!canEditSchedule && !canEditProduction) {
    return (
      <div className="production-station-actions">
        <p className="production-station-action-status" role="status">
          View-only access. Ask an administrator for production edit permissions to use station controls.
        </p>
        {pauseTimer}
      </div>
    );
  }

  return (
    <div className="production-station-actions">
      <div aria-label="Machine job controls" className="production-station-action-bar" role="group">
        {canEditSchedule && (
          <>
            {schedule.status === "IN_PROGRESS" ? (
              <button
                className="production-station-action-button is-pause"
                disabled={isSaving}
                onClick={() => {
                  setPauseReason("");
                  setPauseDetails("");
                  setDialog("pause");
                }}
                type="button"
              >
                Pause
              </button>
            ) : (
              <button
                className="production-station-action-button is-start"
                disabled={
                  isSaving ||
                  (!isMachineAvailable && schedule.status !== "ON_HOLD") ||
                  schedule.status === "COMPLETED" ||
                  hasFailedFirstOff
                }
                onClick={() => void updateScheduleStatus("IN_PROGRESS")}
                title={
                  !isMachineAvailable && schedule.status === "ON_HOLD"
                    ? "Resolve open maintenance tickets before resuming this operation."
                    : !isMachineAvailable
                    ? "Machine must be active before starting work."
                    : hasFailedFirstOff
                      ? "Pass a new first-off check before resuming the operation."
                      : undefined
                }
                type="button"
              >
                {schedule.status === "ON_HOLD" ? "Resume" : "Start"}
              </button>
            )}
          </>
        )}
        {canEditProduction && (
          <>
            <button
              className="production-station-action-button"
              disabled={isSaving || !isMachineAvailable}
              onClick={() => setDialog("first-off")}
              title={!isMachineAvailable ? "Machine must be active to perform a first-off check." : undefined}
              type="button"
            >
              {hasPassedFirstOff ? "First-off check ✓" : "First-off check"}
            </button>
            <button
              className="production-station-action-button is-done"
              disabled={
                isSaving ||
                !isMachineAvailable ||
                schedule.status !== "IN_PROGRESS" ||
                !hasPassedFirstOff
              }
              onClick={() => {
                const remainingOrderQty = job.orderQty === null
                  ? schedule.plannedQty
                  : Math.max(0, job.orderQty - schedule.actualGoodQty);
                setGoodQty(String(Math.min(schedule.plannedQty, remainingOrderQty)));
                setRejectedQty("0");
                setProductionNotes("");
                setDialog("done");
              }}
              title={
                !isMachineAvailable
                  ? "Machine must be active before completing this operation."
                  : !hasPassedFirstOff
                  ? "Complete a passing first-off check before recording output."
                  : schedule.status !== "IN_PROGRESS"
                    ? "Start the operation before completing it."
                    : undefined
              }
              type="button"
            >
              Done
            </button>
          </>
        )}
      </div>
      {pauseTimer}
      {canEditProduction && (
        <p className="production-station-action-hint">
          {hasPassedFirstOff
            ? "First-off passed. Record actual output to complete this operation."
            : hasFailedFirstOff
              ? "First-off failed. Review the nonconformance before continuing."
              : "A passing first-off check is required before recording output."}
        </p>
      )}
      {status && (
        <p
          aria-live="polite"
          className={hasError ? "production-station-action-status is-error" : "production-station-action-status"}
          role={hasError ? "alert" : "status"}
        >
          {status}
        </p>
      )}
      <dialog
        aria-labelledby="production-station-action-title"
        className="production-station-action-dialog"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClose={() => {
          if (dialog) setDialog(null);
        }}
        ref={dialogRef}
      >
        {dialog === "pause" ? (
          <form onSubmit={submitPause}>
            <div className="production-station-action-dialog-heading">
              <h2 id="production-station-action-title">Pause operation</h2>
              <p>Downtime starts as soon as this operation is paused. Breakdowns also open a maintenance ticket.</p>
            </div>
            <label>
              Pause reason
              <select
                onChange={(event) => {
                  const reason = event.target.value;
                  setPauseReason(isProductionOperationPauseReason(reason) ? reason : "");
                  setPauseDetails("");
                }}
                required
                value={pauseReason}
              >
                <option value="">Select a reason</option>
                {PRODUCTION_OPERATION_PAUSE_REASONS
                  .filter((reason) => reason !== "Breakdown" || canEditProduction)
                  .map((reason) => (
                    <option key={reason} value={reason}>{reason}</option>
                  ))}
              </select>
            </label>
            {(pauseReason === "Other" || pauseReason === "Breakdown") && (
              <label>
                {pauseReason === "Breakdown" ? "Breakdown details" : "Details"}
                <input
                  maxLength={200}
                  onChange={(event) => setPauseDetails(event.target.value)}
                  required
                  value={pauseDetails}
                />
              </label>
            )}
            <div className="production-station-action-dialog-buttons">
              <button className="production-station-action-button" disabled={isSaving} onClick={closeDialog} type="button">
                Cancel
              </button>
              <button className="production-station-action-button is-pause" disabled={isSaving} type="submit">
                {isSaving ? "Pausing…" : "Pause operation"}
              </button>
            </div>
            {status && <p role={hasError ? "alert" : "status"}>{status}</p>}
          </form>
        ) : dialog === "first-off" ? (
          <form onSubmit={submitFirstOff}>
            <div className="production-station-action-dialog-heading">
              <h2 id="production-station-action-title">First-off check</h2>
              <p>Verify the first output against the approved artwork and job specification.</p>
            </div>
            <div className="production-station-first-off-checks">
              {firstOffChecks.map((check, index) => (
                <div className="production-station-first-off-check" key={check.checkpoint}>
                  <strong>{check.checkpoint}</strong>
                  <label>
                    Target
                    <input
                      maxLength={120}
                      onChange={(event) => setFirstOffChecks((current) =>
                        current.map((entry, entryIndex) => entryIndex === index
                          ? { ...entry, target: event.target.value }
                          : entry),
                      )}
                      required
                      value={check.target}
                    />
                  </label>
                  <label>
                    Observed
                    <input
                      maxLength={120}
                      onChange={(event) => setFirstOffChecks((current) =>
                        current.map((entry, entryIndex) => entryIndex === index
                          ? { ...entry, observed: event.target.value }
                          : entry),
                      )}
                      required
                      value={check.observed}
                    />
                  </label>
                  <label>
                    Result
                    <select
                      onChange={(event) => {
                        const result = event.target.value;
                        if (isProductionQualityCheckResult(result)) {
                          setFirstOffChecks((current) => current.map((entry, entryIndex) =>
                            entryIndex === index ? { ...entry, result } : entry,
                          ));
                        }
                      }}
                      value={check.result}
                    >
                      <option value="PASS">Pass</option>
                      <option value="FAIL">Fail</option>
                    </select>
                  </label>
                </div>
              ))}
            </div>
            <label>
              Inspection notes
              <textarea
                maxLength={900}
                onChange={(event) => setFirstOffNotes(event.target.value)}
                value={firstOffNotes}
              />
            </label>
            {hasFirstOffFailures && (
              <>
                <label>
                  Nonconformance description
                  <textarea
                    maxLength={1000}
                    onChange={(event) => setFirstOffNcrDescription(event.target.value)}
                    required
                    value={firstOffNcrDescription}
                  />
                </label>
                <label>
                  Severity
                  <select
                    onChange={(event) => {
                      const severity = event.target.value;
                      if (isProductionNonconformanceSeverity(severity)) {
                        setFirstOffNcrSeverity(severity);
                      }
                    }}
                    value={firstOffNcrSeverity}
                  >
                    {PRODUCTION_NONCONFORMANCE_SEVERITIES.map((severity) => (
                      <option key={severity} value={severity}>{severity}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <div className="production-station-action-dialog-buttons">
              <button className="production-station-action-button" disabled={isSaving} onClick={closeDialog} type="button">
                Cancel
              </button>
              <button className="production-station-action-button is-start" disabled={isSaving} type="submit">
                {isSaving ? "Saving…" : "Save first-off check"}
              </button>
            </div>
            {status && <p role={hasError ? "alert" : "status"}>{status}</p>}
          </form>
        ) : dialog === "done" ? (
          <form onSubmit={submitProduction}>
            <div className="production-station-action-dialog-heading">
              <h2 id="production-station-action-title">Complete operation</h2>
              <p>Record actual output for {job.jobNo || "this job"} before closing the operation.</p>
            </div>
            <div className="production-station-action-quantity-row">
              <label>
                Good quantity
                <input
                  min="0"
                  onChange={(event) => setGoodQty(event.target.value)}
                  required
                  type="number"
                  value={goodQty}
                />
              </label>
              <label>
                Rejected quantity
                <input
                  min="0"
                  onChange={(event) => setRejectedQty(event.target.value)}
                  required
                  type="number"
                  value={rejectedQty}
                />
              </label>
            </div>
            <label>
              Shift notes
              <textarea
                maxLength={500}
                onChange={(event) => setProductionNotes(event.target.value)}
                value={productionNotes}
              />
            </label>
            {Number(goodQty) === 0 && Number(rejectedQty) === 0 && (
              <p className="production-station-action-status is-error" role="alert">
                Enter good output or rejected quantity to submit this report.
              </p>
            )}
            <div className="production-station-action-dialog-buttons">
              <button className="production-station-action-button" disabled={isSaving} onClick={closeDialog} type="button">
                Cancel
              </button>
              <button
                className="production-station-action-button is-done"
                disabled={isSaving || (Number(goodQty) === 0 && Number(rejectedQty) === 0)}
                type="submit"
              >
                {isSaving ? "Saving…" : "Record output and complete"}
              </button>
            </div>
            {status && <p role={hasError ? "alert" : "status"}>{status}</p>}
          </form>
        ) : null}
      </dialog>
    </div>
  );
}

function CorrugatorScheduleForm({
  job,
  machines,
  maintenancePlans,
  maintenanceTickets,
  existingSchedule,
  onSaved,
  onCancel,
}: {
  job: ProductionDashboardJob;
  machines: ProductionDashboardMachine[];
  maintenancePlans: ProductionDashboardMaintenancePlan[];
  maintenanceTickets: ProductionDashboardMaintenanceTicket[];
  existingSchedule: ProductionDashboardSchedule | null;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const remainingBalance = getProductionOperationBalance(
    job.orderQty,
    existingSchedule?.actualGoodQty ?? 0,
  );
  const isReschedulingBalance =
    existingSchedule?.status === "COMPLETED" &&
    remainingBalance !== null &&
    remainingBalance > 0;
  const availableMachines = machines.filter(
    (machine) =>
      machine.workspaceId === job.workspaceId &&
      machine.status !== "RETIRED" &&
      isProductionMachineCompatibleWithOperation(
        machine.machineType,
        machine.workCenter,
        "Corrugating",
      ),
  );
  const [form, setForm] = useState<ProductionScheduleForm>(() => {
    if (existingSchedule) {
      return {
        jobId: job.id,
        operation: "Corrugating",
        machineId: availableMachines.some((machine) => machine.id === existingSchedule.machineId)
          ? existingSchedule.machineId ?? ""
          : "",
        scheduledStartAt: localDateTimeValue(new Date(existingSchedule.scheduledStartAt)),
        scheduledEndAt: localDateTimeValue(new Date(existingSchedule.scheduledEndAt)),
        plannedQty: isReschedulingBalance
          ? String(remainingBalance)
          : String(existingSchedule.plannedQty),
        status: isReschedulingBalance ? "PLANNED" : existingSchedule.status,
        notes: existingSchedule.notes,
      };
    }
    return {
      ...createProductionScheduleForm(job.id),
      operation: "Corrugating",
      plannedQty: job.orderQty === null ? "" : String(job.orderQty),
    };
  });
  const workspaceMaintenancePlans = maintenancePlans.filter(
    (plan) => plan.workspaceId === job.workspaceId,
  );
  const workspaceMaintenanceTickets = maintenanceTickets.filter(
    (ticket) => ticket.workspaceId === job.workspaceId,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);

  const submitSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(job.workspaceId)}/operation-schedules`,
        {
          method: "POST",
          body: JSON.stringify({
            ...form,
            scheduledStartAt: new Date(form.scheduledStartAt).toISOString(),
            scheduledEndAt: new Date(form.scheduledEndAt).toISOString(),
          }),
        },
      );
      if (!isRecord(response.schedule)) {
        throw new Error("The server returned an invalid operation schedule.");
      }
      notifyToast(existingSchedule ? "Corrugator schedule updated." : "Corrugator schedule created.");
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="production-planning-form" onSubmit={submitSchedule}>
      <div>
        <span className="production-panel-kicker">CORRUGATING</span>
        <h3>
          {isReschedulingBalance
            ? "Reschedule corrugator balance"
            : existingSchedule
              ? "Update corrugator schedule"
              : "Schedule to Corrugator"}
        </h3>
      </div>
      <div className="production-order-booking-row">
        <label className="production-order-booking-field">
          Machine
          <select
            disabled={!availableMachines.length}
            onChange={(event) => {
              const machineId = event.currentTarget.value;
              setForm((current) => ({ ...current, machineId }));
            }}
            required
            value={form.machineId}
          >
            <option value="">
              {availableMachines.length
                ? "Select a machine"
                : "Register a corrugator first"}
            </option>
            {availableMachines.map((machine) => (
              <option key={machine.id} value={machine.id}>
                {machine.machineNo} — {machine.name}
              </option>
            ))}
          </select>
        </label>
        <label className="production-order-booking-field">
          Planned quantity
          {remainingBalance !== null && remainingBalance > 0 && (
            <small>Remaining order balance: {remainingBalance.toLocaleString("en-KE")}</small>
          )}
          <input
            max={remainingBalance !== null && remainingBalance > 0
              ? remainingBalance
              : undefined}
            min="1"
            onChange={(event) => setForm((current) => ({ ...current, plannedQty: event.target.value }))}
            required
            type="number"
            value={form.plannedQty}
          />
        </label>
      </div>
      <div className="production-order-booking-row">
        <label className="production-order-booking-field">
          Start
          <input
            onChange={(event) => setForm((current) => ({ ...current, scheduledStartAt: event.target.value }))}
            required
            type="datetime-local"
            value={form.scheduledStartAt}
          />
        </label>
        <label className="production-order-booking-field">
          End
          <input
            min={form.scheduledStartAt}
            onChange={(event) => setForm((current) => ({ ...current, scheduledEndAt: event.target.value }))}
            required
            type="datetime-local"
            value={form.scheduledEndAt}
          />
        </label>
      </div>
      <MachineMaintenanceNotice
        machineId={form.machineId}
        scheduledStartAt={form.scheduledStartAt}
        scheduledEndAt={form.scheduledEndAt}
        plans={workspaceMaintenancePlans}
        tickets={workspaceMaintenanceTickets}
      />
      <label className="production-order-booking-field">
        Notes
        <input
          maxLength={500}
          onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
          value={form.notes}
        />
      </label>
      {status && (
        <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>
          {status}
        </p>
      )}
      <div className="production-order-booking-actions">
        <button
          className="production-primary-button"
          disabled={isSaving || !availableMachines.length}
          type="submit"
        >
          {isSaving ? "Saving…" : existingSchedule ? "Update schedule" : "Schedule operation"}
        </button>
        <button className="production-text-action" disabled={isSaving} onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </form>
  );
}

function ShopFloorExecutionBoard({
  workspaces,
  schedules,
  operationRuns,
  preferredWorkspaceId,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  schedules: ProductionDashboardSchedule[];
  operationRuns: ProductionDashboardRun[];
  preferredWorkspaceId: string;
  onSaved: () => void;
}) {
  const productionWorkspaces = workspaces.filter(
    (workspace) => hasProductionRole(workspace.role, "PRODUCTION"),
  );
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const [selectedScheduleId, setSelectedScheduleId] = useState("");
  const [form, setForm] = useState({
    goodQty: "0",
    rejectedQty: "0",
    notes: "",
    completeOperation: false,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const workspaceSchedules = schedules
    .filter((schedule) => schedule.workspaceId === workspaceId)
    .sort((left, right) => left.scheduledStartAt.localeCompare(right.scheduledStartAt));
  const selectedSchedule = workspaceSchedules.find(
    (schedule) => schedule.id === selectedScheduleId && schedule.status !== "COMPLETED",
  );
  const recentRuns = operationRuns
    .filter((run) => run.workspaceId === workspaceId)
    .sort((left, right) => right.recordedAt.localeCompare(left.recordedAt));

  const changeWorkspace = (nextWorkspaceId: string) => {
    setWorkspaceId(nextWorkspaceId);
    setSelectedScheduleId("");
    setStatus("");
  };

  const selectSchedule = (scheduleId: string) => {
    setSelectedScheduleId(scheduleId);
    setForm({ goodQty: "0", rejectedQty: "0", notes: "", completeOperation: false });
    setStatus("");
  };

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedSchedule) return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/operation-schedules/${encodeURIComponent(selectedSchedule.id)}/runs`,
        { method: "POST", body: JSON.stringify(form) },
      );
      if (!isRecord(response.run)) {
        throw new Error("The server returned an invalid production report.");
      }
      notifyToast("Production output recorded.");
      setSelectedScheduleId("");
      setForm({ goodQty: "0", rejectedQty: "0", notes: "", completeOperation: false });
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">SHOP FLOOR</span>
            <h2>Scheduled operations</h2>
          </div>
          <span className="production-panel-total">{workspaceSchedules.length} operations</span>
        </div>
        {productionWorkspaces.length > 1 && (
          <label className="production-order-booking-field production-execution-workspace">
            Production workspace
            <select onChange={(event) => changeWorkspace(event.target.value)} value={workspaceId}>
              {productionWorkspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
              ))}
            </select>
          </label>
        )}
        {workspaceSchedules.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table production-execution-table">
              <thead>
                <tr>
                  <th scope="col">Job sheet</th>
                  <th scope="col">Operation</th>
                  <th scope="col">Machine</th>
                  <th scope="col">Planned</th>
                  <th scope="col">Good output</th>
                  <th scope="col">Rejected</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {workspaceSchedules.map((schedule) => (
                  <tr key={schedule.id}>
                    <td>
                      <strong>{schedule.jobNo || "—"}</strong>
                      <small className="production-schedule-job-name">{schedule.jobName || schedule.customer}</small>
                    </td>
                    <td>{schedule.operation}</td>
                    <td>{schedule.machineLabel}</td>
                    <td>{schedule.plannedQty.toLocaleString("en-KE")}</td>
                    <td>{schedule.actualGoodQty.toLocaleString("en-KE")}</td>
                    <td>{schedule.actualRejectedQty.toLocaleString("en-KE")}</td>
                    <td>
                      <span className={`production-schedule-status status-${schedule.status.toLowerCase()}`}>
                        {schedule.status.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>
                      <button
                        className="production-table-action"
                        disabled={schedule.status === "COMPLETED"}
                        onClick={() => selectSchedule(schedule.id)}
                        type="button"
                      >
                        {schedule.status === "COMPLETED"
                          ? "Complete"
                          : selectedScheduleId === schedule.id
                            ? "Selected"
                            : "Record output"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiActivity /></span>
            <h3>No operations ready for reporting</h3>
            <p>Schedule a production operation before recording shop-floor output.</p>
          </div>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">PRODUCTION REPORT</span>
            <h2>{selectedSchedule ? `${selectedSchedule.operation} — ${selectedSchedule.jobNo || selectedSchedule.jobName}` : "Record actual output"}</h2>
          </div>
          {selectedSchedule && (
            <span className="production-panel-total">
              Planned {selectedSchedule.plannedQty.toLocaleString("en-KE")}
            </span>
          )}
        </div>
        {selectedSchedule ? (
          <form className="production-planning-form" onSubmit={submitReport}>
            <div className="production-order-booking-row">
              <label className="production-order-booking-field">
                Good quantity
                <input
                  min="0"
                  onChange={(event) => setForm((current) => ({ ...current, goodQty: event.target.value }))}
                  required
                  type="number"
                  value={form.goodQty}
                />
              </label>
              <label className="production-order-booking-field">
                Rejected quantity
                <input
                  min="0"
                  onChange={(event) => setForm((current) => ({ ...current, rejectedQty: event.target.value }))}
                  required
                  type="number"
                  value={form.rejectedQty}
                />
              </label>
            </div>
            <label className="production-order-booking-field">
              Notes
              <input
                maxLength={500}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                placeholder="Optional shift notes or reject details"
                value={form.notes}
              />
            </label>
            <label className="production-execution-complete">
              <input
                checked={form.completeOperation}
                onChange={(event) => setForm((current) => ({ ...current, completeOperation: event.target.checked }))}
                type="checkbox"
              />
              Mark this operation complete after saving the report
            </label>
            {status && (
              <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>
                {status}
              </p>
            )}
            <div className="production-order-booking-actions">
              <button className="production-primary-button" disabled={isSaving} type="submit">
                {isSaving ? "Saving…" : "Record production"}
              </button>
              <button
                className="production-text-action"
                onClick={() => selectSchedule("")}
                type="button"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <p className="production-chart-empty">
            Select a scheduled operation to report good output, rejects, and completion.
          </p>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">SHIFT REPORTS</span>
            <h2>Recent production output</h2>
          </div>
          <span className="production-panel-total">Latest {recentRuns.length} reports</span>
        </div>
        {recentRuns.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table">
              <thead>
                <tr>
                  <th scope="col">Recorded</th>
                  <th scope="col">Job sheet</th>
                  <th scope="col">Operation</th>
                  <th scope="col">Machine</th>
                  <th scope="col">Good</th>
                  <th scope="col">Rejected</th>
                  <th scope="col">Operator</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {recentRuns.map((run) => (
                  <tr key={run.id}>
                    <td>{formatScheduleDate(run.recordedAt)}</td>
                    <td>{run.jobNo || "—"}</td>
                    <td>{run.operation}</td>
                    <td>{run.machineLabel}</td>
                    <td>{run.goodQty.toLocaleString("en-KE")}</td>
                    <td>{run.rejectedQty.toLocaleString("en-KE")}</td>
                    <td>{run.recordedByName}</td>
                    <td className="production-schedule-notes">{run.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="production-chart-empty">Production reports will appear here as operators record output.</p>
        )}
      </section>
    </>
  );
}

const DEFAULT_QUALITY_CHECKPOINTS: ProductionQualityCheckInput[] = [
  { checkpoint: "Board grade / flute", target: "", observed: "", result: "PASS" },
  { checkpoint: "Sheet dimensions", target: "", observed: "", result: "PASS" },
  { checkpoint: "Print and color", target: "", observed: "", result: "PASS" },
  { checkpoint: "Die-cut and crease", target: "", observed: "", result: "PASS" },
  { checkpoint: "Joint and glue", target: "", observed: "", result: "PASS" },
];

function createQualityInspectionDraft(jobId: string): ProductionQualityInspectionInput {
  return {
    jobId,
    scheduleId: "",
    inspectionType: "IN_PROCESS",
    sampleQty: "1",
    rejectedQty: "0",
    checks: DEFAULT_QUALITY_CHECKPOINTS.map((check) => ({ ...check })),
    notes: "",
    ncrDescription: "",
    ncrSeverity: "MEDIUM",
  };
}

function QualityManagementBoard({
  workspaces,
  jobs,
  schedules,
  inspections,
  nonconformances,
  qualityMetrics,
  preferredWorkspaceId,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  jobs: ProductionDashboardJob[];
  schedules: ProductionDashboardSchedule[];
  inspections: ProductionDashboardQualityInspection[];
  nonconformances: ProductionDashboardNonconformance[];
  qualityMetrics: ProductionDashboardQualityMetrics[];
  preferredWorkspaceId: string;
  onSaved: () => void;
}) {
  const productionWorkspaces = workspaces.filter(
    (workspace) => hasProductionRole(workspace.role, "PRODUCTION"),
  );
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const workspaceJobs = jobs.filter((job) => job.workspaceId === workspaceId);
  const [draft, setDraft] = useState(() =>
    createQualityInspectionDraft(workspaceJobs[0]?.id ?? ""),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const workspaceInspections = inspections.filter(
    (inspection) => inspection.workspaceId === workspaceId,
  );
  const workspaceNcrs = nonconformances.filter(
    (ncr) => ncr.workspaceId === workspaceId,
  );
  const workspaceQualityMetrics = qualityMetrics.find(
    (metrics) => metrics.workspaceId === workspaceId,
  );
  const inspectionCount = workspaceQualityMetrics?.inspections ?? 0;
  const passedInspectionCount = workspaceQualityMetrics?.passed ?? 0;
  const inspectionPassRate = inspectionCount
    ? Math.round((passedInspectionCount / inspectionCount) * 100)
    : 0;
  const openNcrCount = workspaceQualityMetrics?.openNcrs ?? 0;
  const rejectedUnitCount = workspaceQualityMetrics?.rejectedUnits ?? 0;
  const sampledUnitCount = workspaceQualityMetrics?.sampledUnits ?? 0;
  const sampleRejectRate = sampledUnitCount
    ? ((rejectedUnitCount / sampledUnitCount) * 100).toFixed(1)
    : "0.0";
  const productionSchedules = schedules.filter(
    (schedule) => schedule.workspaceId === workspaceId,
  );
  const hasInspectionFailure = Number(draft.rejectedQty) > 0 ||
    draft.checks.some((check) => check.result === "FAIL");

  const changeWorkspace = (nextWorkspaceId: string) => {
    const nextJobId = jobs.find((job) => job.workspaceId === nextWorkspaceId)?.id ?? "";
    setWorkspaceId(nextWorkspaceId);
    setDraft(createQualityInspectionDraft(nextJobId));
    setStatus("");
  };

  const updateCheck = (
    index: number,
    key: keyof ProductionQualityCheckInput,
    value: string,
  ) => {
    if (key === "result") {
      if (!isProductionQualityCheckResult(value)) return;
      setDraft((current) => ({
        ...current,
        checks: current.checks.map((check, checkIndex) =>
          checkIndex === index ? { ...check, result: value } : check,
        ),
      }));
      return;
    }
    setDraft((current) => ({
      ...current,
      checks: current.checks.map((check, checkIndex) =>
        checkIndex === index
          ? { ...check, [key]: value }
          : check,
      ),
    }));
  };

  const submitInspection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/quality/inspections`,
        { method: "POST", body: JSON.stringify(draft) },
      );
      if (!isRecord(response.inspection) || typeof response.inspection.inspectionNo !== "string") {
        throw new Error("The server returned an invalid quality inspection.");
      }
      const nonconformance = isRecord(response.nonconformance) ? response.nonconformance : null;
      setStatus(nonconformance
        ? `Inspection ${response.inspection.inspectionNo} saved; NCR ${String(nonconformance.ncrNo ?? "")} opened.`
        : `Inspection ${response.inspection.inspectionNo} saved with a pass result.`);
      setDraft(createQualityInspectionDraft(workspaceJobs[0]?.id ?? ""));
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <section className="production-quality-summary-grid" aria-label="Quality metrics">
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-blue" aria-hidden="true"><FiCheckSquare /></span>
          <p>Inspections recorded</p>
          <strong>{inspectionCount}</strong>
          <small>{workspaceQualityMetrics?.failed ?? 0} failed inspections</small>
        </article>
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-green" aria-hidden="true"><FiCheckSquare /></span>
          <p>Inspection pass rate</p>
          <strong>{inspectionPassRate}%</strong>
          <small>{passedInspectionCount} passed inspections</small>
        </article>
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-red" aria-hidden="true"><FiAlertTriangle /></span>
          <p>Open nonconformances</p>
          <strong>{openNcrCount}</strong>
          <small>Awaiting corrective action</small>
        </article>
        <article className="production-kpi-card">
          <span className="production-kpi-icon kpi-amber" aria-hidden="true"><FiFlag /></span>
          <p>Sample reject rate</p>
          <strong>{sampleRejectRate}%</strong>
          <small>{rejectedUnitCount.toLocaleString("en-KE")} rejected of {sampledUnitCount.toLocaleString("en-KE")} inspected</small>
        </article>
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">QUALITY ASSURANCE</span>
            <h2>Record an inspection</h2>
          </div>
          {productionWorkspaces.length > 1 && (
            <label className="production-order-booking-field production-quality-workspace">
              Workspace
              <select onChange={(event) => changeWorkspace(event.target.value)} value={workspaceId}>
                {productionWorkspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <form className="production-planning-form production-quality-inspection-form" onSubmit={submitInspection}>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Job sheet
              <select
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  jobId: event.target.value,
                  scheduleId: "",
                }))}
                required
                value={draft.jobId}
              >
                <option value="">Select a job</option>
                {workspaceJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.jobNo || "Unnumbered"} — {job.jobName || job.customer || "Untitled job"}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              Inspection stage
              <select
                onChange={(event) => {
                  const inspectionType = event.target.value;
                  if (isProductionQualityInspectionType(inspectionType)) {
                    setDraft((current) => ({ ...current, inspectionType }));
                  }
                }}
                value={draft.inspectionType}
              >
                {PRODUCTION_QUALITY_INSPECTION_TYPES.map((type) => (
                  <option key={type} value={type}>{type.replaceAll("_", " ")}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="production-order-booking-field">
            Related operation (optional)
            <select
              disabled={!draft.jobId}
              onChange={(event) => setDraft((current) => ({ ...current, scheduleId: event.target.value }))}
              value={draft.scheduleId}
            >
              <option value="">Not linked to an operation</option>
              {productionSchedules
                .filter((schedule) => schedule.jobId === draft.jobId)
                .map((schedule) => (
                  <option key={schedule.id} value={schedule.id}>
                    {schedule.operation} — {schedule.machineLabel} ({schedule.status.replaceAll("_", " ")})
                  </option>
                ))}
            </select>
          </label>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Sample quantity
              <input
                max="1000000000"
                min="1"
                onChange={(event) => setDraft((current) => ({ ...current, sampleQty: event.target.value }))}
                required
                type="number"
                value={draft.sampleQty}
              />
            </label>
            <label className="production-order-booking-field">
              Rejected units in sample
              <input
                max={draft.sampleQty || undefined}
                min="0"
                onChange={(event) => setDraft((current) => ({ ...current, rejectedQty: event.target.value }))}
                required
                type="number"
                value={draft.rejectedQty}
              />
            </label>
          </div>
          <div className="production-quality-checks">
            <div className="production-panel-heading">
              <div>
                <span className="production-panel-kicker">CARTON CHECKPOINTS</span>
                <h3>Specification checks</h3>
              </div>
              <button
                className="production-text-action"
                disabled={draft.checks.length >= 30}
                onClick={() => setDraft((current) => ({
                  ...current,
                  checks: [
                    ...current.checks,
                    { checkpoint: "", target: "", observed: "", result: "PASS" },
                  ],
                }))}
                type="button"
              >
                <FiPlus aria-hidden="true" /> Add check
              </button>
            </div>
            {draft.checks.map((check, index) => (
              <div className="production-quality-check-row" key={`quality-check-${index}`}>
                <label className="production-order-booking-field">
                  Checkpoint
                  <input
                    maxLength={100}
                    onChange={(event) => updateCheck(index, "checkpoint", event.target.value)}
                    required
                    value={check.checkpoint}
                  />
                </label>
                <label className="production-order-booking-field">
                  Target / specification
                  <input
                    maxLength={120}
                    onChange={(event) => updateCheck(index, "target", event.target.value)}
                    required
                    value={check.target}
                  />
                </label>
                <label className="production-order-booking-field">
                  Observed
                  <input
                    maxLength={120}
                    onChange={(event) => updateCheck(index, "observed", event.target.value)}
                    required
                    value={check.observed}
                  />
                </label>
                <label className="production-order-booking-field">
                  Result
                  <select
                    onChange={(event) => updateCheck(index, "result", event.target.value)}
                    value={check.result}
                  >
                    {PRODUCTION_QUALITY_CHECK_RESULTS.map((result) => (
                      <option key={result} value={result}>{result.replaceAll("_", " ")}</option>
                    ))}
                  </select>
                </label>
                {draft.checks.length > 1 && (
                  <button
                    aria-label={`Remove checkpoint ${index + 1}`}
                    className="production-table-action production-quality-remove"
                    onClick={() => setDraft((current) => ({
                      ...current,
                      checks: current.checks.filter((_, checkIndex) => checkIndex !== index),
                    }))}
                    type="button"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
          <label className="production-order-booking-field">
            Inspection notes
            <input
              maxLength={1000}
              onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
              value={draft.notes}
            />
          </label>
          {hasInspectionFailure && (
            <div className="production-quality-ncr-prompt">
              <strong>Failure detected — an NCR will be opened with this inspection.</strong>
              <label className="production-order-booking-field">
                Nonconformance description
                <textarea
                  maxLength={1000}
                  onChange={(event) => setDraft((current) => ({
                    ...current,
                    ncrDescription: event.target.value,
                  }))}
                  required
                  rows={3}
                  value={draft.ncrDescription}
                />
              </label>
              <label className="production-order-booking-field">
                Severity
                <select
                  onChange={(event) => {
                    const ncrSeverity = event.target.value;
                    if (isProductionNonconformanceSeverity(ncrSeverity)) {
                      setDraft((current) => ({ ...current, ncrSeverity }));
                    }
                  }}
                  value={draft.ncrSeverity}
                >
                  {PRODUCTION_NONCONFORMANCE_SEVERITIES.map((severity) => (
                    <option key={severity} value={severity}>{severity}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {status && (
            <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>
              {status}
            </p>
          )}
          <div className="production-order-booking-actions">
            <button className="production-primary-button" disabled={isSaving || !workspaceJobs.length} type="submit">
              {isSaving ? "Saving…" : "Save inspection"}
            </button>
          </div>
          {!workspaceJobs.length && (
            <p className="production-chart-empty">Book a job in this workspace before recording an inspection.</p>
          )}
        </form>
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">INSPECTION REGISTER</span>
            <h2>Recent quality inspections</h2>
          </div>
          <span className="production-panel-total">Latest {workspaceInspections.length} records</span>
        </div>
        {workspaceInspections.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table production-quality-table">
              <thead>
                <tr>
                  <th scope="col">Inspection</th>
                  <th scope="col">Job sheet</th>
                  <th scope="col">Stage / operation</th>
                  <th scope="col">Sample</th>
                  <th scope="col">Rejected</th>
                  <th scope="col">Result</th>
                  <th scope="col">Inspector</th>
                  <th scope="col">Date</th>
                  <th scope="col">Notes</th>
                  <th scope="col">Checks</th>
                </tr>
              </thead>
              <tbody>
                {workspaceInspections.map((inspection) => (
                  <tr key={inspection.id}>
                    <td><strong>{inspection.inspectionNo}</strong></td>
                    <td>
                      <strong>{inspection.jobNo || "—"}</strong>
                      <small className="production-schedule-job-name">{inspection.jobName}</small>
                    </td>
                    <td>
                      {inspection.inspectionType.replaceAll("_", " ")}
                      {inspection.operation && <small className="production-schedule-job-name">{inspection.operation}</small>}
                    </td>
                    <td>{inspection.sampleQty.toLocaleString("en-KE")}</td>
                    <td>{inspection.rejectedQty.toLocaleString("en-KE")}</td>
                    <td>
                      <span className={`production-schedule-status status-${inspection.result.toLowerCase()}`}>
                        {inspection.result}
                      </span>
                    </td>
                    <td>{inspection.inspectorName}</td>
                    <td>{formatScheduleDate(inspection.inspectedAt)}</td>
                    <td className="production-schedule-notes">{inspection.notes || "—"}</td>
                    <td>
                      <details className="production-quality-check-details">
                        <summary>{inspection.checks.length} checks</summary>
                        <ul>
                          {inspection.checks.map((check, index) => (
                            <li key={`${inspection.id}-check-${index}`}>
                              <strong>{check.checkpoint}</strong>
                              <span>{check.target} → {check.observed}</span>
                              <span className={`production-quality-result result-${check.result.toLowerCase()}`}>
                                {check.result.replaceAll("_", " ")}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiCheckSquare /></span>
            <h3>No inspections recorded</h3>
            <p>Inspection results will appear here as quality checks are completed.</p>
          </div>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">CORRECTIVE ACTION</span>
            <h2>Nonconformance register</h2>
          </div>
          <span className="production-panel-total">
            Latest {workspaceNcrs.length} of {workspaceQualityMetrics?.totalNcrs ?? 0}
          </span>
        </div>
        {workspaceNcrs.length ? (
          <div className="production-quality-ncr-list">
            {workspaceNcrs.map((ncr) => (
              <QualityNonconformanceCard
                key={`${ncr.id}:${ncr.updatedAt}`}
                nonconformance={ncr}
                onSaved={onSaved}
                workspaceId={workspaceId}
              />
            ))}
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiCheckSquare /></span>
            <h3>No nonconformances</h3>
            <p>Failed inspections automatically open a corrective-action record here.</p>
          </div>
        )}
      </section>
    </>
  );
}

function QualityNonconformanceCard({
  nonconformance,
  workspaceId,
  onSaved,
}: {
  nonconformance: ProductionDashboardNonconformance;
  workspaceId: string;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<ProductionNonconformanceUpdateInput>(() => ({
    status: "IN_PROGRESS",
    rootCause: nonconformance.rootCause,
    correctiveAction: nonconformance.correctiveAction,
    disposition: nonconformance.disposition,
    resolutionNotes: nonconformance.resolutionNotes,
  }));
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [hasError, setHasError] = useState(false);

  const submitUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatusMessage("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/quality/nonconformances/${encodeURIComponent(nonconformance.id)}`,
        { method: "PATCH", body: JSON.stringify(form) },
      );
      notifyToast(form.status === "CLOSED" ? "Nonconformance closed." : "Corrective-action plan saved.");
      setStatusMessage("");
      onSaved();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <article className="production-quality-ncr-card">
      <div className="production-quality-ncr-heading">
        <div>
          <strong>{nonconformance.ncrNo}</strong>
          <span>{nonconformance.jobNo || "Job"} — {nonconformance.jobName}</span>
        </div>
        <div className="production-quality-ncr-badges">
          <span className={`production-quality-severity severity-${nonconformance.severity.toLowerCase()}`}>
            {nonconformance.severity}
          </span>
          <span className={`production-schedule-status status-${nonconformance.status.toLowerCase()}`}>
            {nonconformance.status.replaceAll("_", " ")}
          </span>
        </div>
      </div>
      <p className="production-quality-ncr-description">{nonconformance.description}</p>
      <div className="production-quality-ncr-meta">
        <span>Affected: {nonconformance.affectedQty.toLocaleString("en-KE")} units</span>
        <span>Disposition: {nonconformance.disposition.replaceAll("_", " ")}</span>
        <span>Raised {formatScheduleDate(nonconformance.createdAt)} by {nonconformance.createdByName}</span>
        {nonconformance.inspectionNo && <span>Inspection {nonconformance.inspectionNo}</span>}
        {nonconformance.status !== "OPEN" && (
          <span>Last updated by {nonconformance.updatedByName}</span>
        )}
        {nonconformance.closedAt && (
          <span>Closed {formatScheduleDate(nonconformance.closedAt)} by {nonconformance.resolvedByName}</span>
        )}
      </div>
      {nonconformance.status !== "CLOSED" ? (
        <form className="production-quality-resolution-form" onSubmit={submitUpdate}>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Root cause
              <textarea
                maxLength={1000}
                onChange={(event) => setForm((current) => ({ ...current, rootCause: event.target.value }))}
                required={form.status === "CLOSED"}
                rows={2}
                value={form.rootCause}
              />
            </label>
            <label className="production-order-booking-field">
              Corrective action
              <textarea
                maxLength={1000}
                onChange={(event) => setForm((current) => ({ ...current, correctiveAction: event.target.value }))}
                required={form.status === "CLOSED"}
                rows={2}
                value={form.correctiveAction}
              />
            </label>
          </div>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Disposition
              <select
                onChange={(event) => {
                  const disposition = event.target.value;
                  if (isProductionNonconformanceDisposition(disposition)) {
                    setForm((current) => ({ ...current, disposition }));
                  }
                }}
                required={form.status === "CLOSED"}
                value={form.disposition}
              >
                {PRODUCTION_NONCONFORMANCE_DISPOSITIONS.map((disposition) => (
                  <option key={disposition} value={disposition}>
                    {disposition.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              Resolution / verification notes
              <textarea
                maxLength={1000}
                onChange={(event) => setForm((current) => ({
                  ...current,
                  resolutionNotes: event.target.value,
                }))}
                required={form.status === "CLOSED"}
                rows={2}
                value={form.resolutionNotes}
              />
            </label>
          </div>
          {nonconformance.status === "IN_PROGRESS" && (
            <label className="production-order-booking-field production-quality-status-field">
              Workflow status
              <select
                onChange={(event) => setForm((current) => ({
                  ...current,
                  status: event.target.value === "CLOSED" ? "CLOSED" : "IN_PROGRESS",
                }))}
                value={form.status}
              >
                <option value="IN_PROGRESS">In progress</option>
                <option value="CLOSED">Close NCR</option>
              </select>
            </label>
          )}
          {statusMessage && (
            <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>
              {statusMessage}
            </p>
          )}
          <button className="production-primary-button" disabled={isSaving} type="submit">
            {isSaving
              ? "Saving…"
              : nonconformance.status === "OPEN"
                ? "Start investigation"
                : form.status === "CLOSED"
                  ? "Close nonconformance"
                  : "Save action plan"}
          </button>
        </form>
      ) : (
        <div className="production-quality-closed-summary">
          <p><strong>Root cause:</strong> {nonconformance.rootCause}</p>
          <p><strong>Corrective action:</strong> {nonconformance.correctiveAction}</p>
          <p><strong>Verification:</strong> {nonconformance.resolutionNotes}</p>
        </div>
      )}
    </article>
  );
}

function formatSupplyQuantity(value: string) {
  const quantity = Number(value);
  return Number.isFinite(quantity)
    ? quantity.toLocaleString("en-KE", { maximumFractionDigits: 3 })
    : value;
}

function ProcurementBoard({
  workspaces,
  materials,
  suppliers,
  purchaseOrders,
  preferredWorkspaceId,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  materials: ProductionDashboardMaterial[];
  suppliers: ProductionDashboardSupplier[];
  purchaseOrders: ProductionDashboardPurchaseOrder[];
  preferredWorkspaceId: string;
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const workspaceMaterials = materials.filter((material) => material.workspaceId === workspaceId);
  const activeMaterials = workspaceMaterials.filter((material) => material.active);
  const workspaceSuppliers = suppliers.filter((supplier) => supplier.workspaceId === workspaceId);
  const activeSuppliers = workspaceSuppliers.filter((supplier) => supplier.active);
  const workspaceOrders = purchaseOrders.filter((order) => order.workspaceId === workspaceId);
  const [materialForm, setMaterialForm] = useState({
    name: "",
    category: "PAPER",
    unit: "kg",
    reorderPoint: "0",
  });
  const [supplierForm, setSupplierForm] = useState({
    name: "",
    contactPerson: "",
    phone: "",
    email: "",
    address: "",
  });
  const [selectedSupplierId, setSelectedSupplierId] = useState("");
  const [supplierEmail, setSupplierEmail] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [deliveryTerms, setDeliveryTerms] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [orderLines, setOrderLines] = useState<Array<{ materialId: string; quantity: string }>>([
    { materialId: "", quantity: "" },
  ]);
  const [receivingOrderId, setReceivingOrderId] = useState("");
  const [receiptQuantities, setReceiptQuantities] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [sendingOrderId, setSendingOrderId] = useState("");
  const [purchaseOrderEmailStatus, setPurchaseOrderEmailStatus] = useState<{
    orderId: string;
    message: string;
    isError: boolean;
  } | null>(null);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);

  const changeWorkspace = (nextWorkspaceId: string) => {
    setWorkspaceId(nextWorkspaceId);
    setSelectedSupplierId("");
    setSupplierEmail("");
    setOrderLines([{ materialId: "", quantity: "" }]);
    setReceivingOrderId("");
    setReceiptQuantities({});
    setStatus("");
  };

  const createMaterial = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/materials`,
        { method: "POST", body: JSON.stringify(materialForm) },
      );
      if (!isRecord(response.material) || typeof response.material.code !== "string") {
        throw new Error("The server returned an invalid material.");
      }
      setMaterialForm({ name: "", category: "PAPER", unit: "kg", reorderPoint: "0" });
      notifyToast(`Material created with code ${response.material.code}.`);
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const createSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/suppliers`,
        { method: "POST", body: JSON.stringify(supplierForm) },
      );
      if (!isRecord(response.supplier) || typeof response.supplier.code !== "string") {
        throw new Error("The server returned an invalid supplier.");
      }
      setSupplierForm({ name: "", contactPerson: "", phone: "", email: "", address: "" });
      notifyToast(`Supplier created with code ${response.supplier.code}.`);
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const createPurchaseOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/purchase-orders`,
        {
          method: "POST",
          body: JSON.stringify({
            supplierId: selectedSupplierId,
            supplierEmail,
            expectedAt,
            deliveryTerms,
            notes: orderNotes,
            lines: orderLines,
          }),
        },
      );
      if (!isRecord(response.purchaseOrder) || typeof response.purchaseOrder.orderNo !== "string") {
        throw new Error("The server returned an invalid purchase order.");
      }
      setSelectedSupplierId("");
      setSupplierEmail("");
      setExpectedAt("");
      setDeliveryTerms("");
      setOrderNotes("");
      setOrderLines([{ materialId: activeMaterials[0]?.id ?? "", quantity: "" }]);
      notifyToast(`Purchase order ${response.purchaseOrder.orderNo} created.`);
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const sendPurchaseOrderEmail = async (
    purchaseOrder: ProductionDashboardPurchaseOrder,
  ) => {
    setSendingOrderId(purchaseOrder.id);
    setPurchaseOrderEmailStatus(null);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/purchase-orders/${encodeURIComponent(purchaseOrder.id)}/send`,
        { method: "POST" },
      );
      if (typeof response.sentTo !== "string") {
        throw new Error("The server did not confirm the supplier email.");
      }
      const message = `Purchase order emailed to ${response.sentTo}.`;
      setPurchaseOrderEmailStatus({
        orderId: purchaseOrder.id,
        message,
        isError: false,
      });
      notifyToast(message);
    } catch (error) {
      setPurchaseOrderEmailStatus({
        orderId: purchaseOrder.id,
        message: error instanceof Error ? error.message : String(error),
        isError: true,
      });
    } finally {
      setSendingOrderId("");
    }
  };

  const openReceipt = (purchaseOrder: ProductionDashboardPurchaseOrder) => {
    setReceivingOrderId(purchaseOrder.id);
    setReceiptQuantities(Object.fromEntries(
      purchaseOrder.lines.map((line) => [line.id, ""]),
    ));
    setStatus("");
  };

  const receivePurchaseOrder = async (
    event: FormEvent<HTMLFormElement>,
    purchaseOrder: ProductionDashboardPurchaseOrder,
  ) => {
    event.preventDefault();
    const lines = Object.entries(receiptQuantities)
      .filter(([, quantity]) => quantity.trim())
      .map(([purchaseOrderLineId, quantity]) => ({ purchaseOrderLineId, quantity }));
    if (!lines.length) {
      setStatus("Enter a receipt quantity for at least one line.");
      setHasError(true);
      return;
    }
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/purchase-orders/${encodeURIComponent(purchaseOrder.id)}/receipts`,
        { method: "POST", body: JSON.stringify({ lines }) },
      );
      setReceivingOrderId("");
      setReceiptQuantities({});
      notifyToast(`Goods received against ${purchaseOrder.orderNo}.`);
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">SUPPLY SETUP</span>
            <h2>Materials and suppliers</h2>
          </div>
          {workspaces.length > 1 && (
            <label className="production-workspace-filter">
              <span>Workspace</span>
              <select onChange={(event) => changeWorkspace(event.target.value)} value={workspaceId}>
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="production-supply-setup-grid">
          <details className="production-supply-details">
            <summary>Add material</summary>
            <form className="production-supply-form" onSubmit={createMaterial}>
              <label className="production-order-booking-field">
                Material name
                <input maxLength={120} onChange={(event) => setMaterialForm((current) => ({ ...current, name: event.target.value }))} required value={materialForm.name} />
              </label>
              <div className="production-order-booking-row">
                <label className="production-order-booking-field">
                  Category
                  <select onChange={(event) => setMaterialForm((current) => ({ ...current, category: event.target.value }))} value={materialForm.category}>
                    {PRODUCTION_MATERIAL_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                  </select>
                </label>
                <label className="production-order-booking-field">
                  Unit
                  <select onChange={(event) => setMaterialForm((current) => ({ ...current, unit: event.target.value }))} value={materialForm.unit}>
                    {PRODUCTION_MATERIAL_UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                  </select>
                </label>
              </div>
              <label className="production-order-booking-field">
                Reorder point ({materialForm.unit})
                <input min="0" onChange={(event) => setMaterialForm((current) => ({ ...current, reorderPoint: event.target.value }))} required step="0.001" type="number" value={materialForm.reorderPoint} />
              </label>
              <button className="production-primary-button" disabled={isSaving} type="submit">Save material</button>
            </form>
          </details>
          <details className="production-supply-details">
            <summary>Add supplier</summary>
            <form className="production-supply-form" onSubmit={createSupplier}>
              <label className="production-order-booking-field">
                Supplier name
                <input maxLength={120} onChange={(event) => setSupplierForm((current) => ({ ...current, name: event.target.value }))} required value={supplierForm.name} />
              </label>
              <label className="production-order-booking-field">
                Contact person
                <input maxLength={120} onChange={(event) => setSupplierForm((current) => ({ ...current, contactPerson: event.target.value }))} value={supplierForm.contactPerson} />
              </label>
              <div className="production-order-booking-row">
                <label className="production-order-booking-field">
                  Phone
                  <input maxLength={40} onChange={(event) => setSupplierForm((current) => ({ ...current, phone: event.target.value }))} value={supplierForm.phone} />
                </label>
                <label className="production-order-booking-field">
                  Email
                  <input maxLength={254} onChange={(event) => setSupplierForm((current) => ({ ...current, email: event.target.value }))} type="email" value={supplierForm.email} />
                </label>
              </div>
              <label className="production-order-booking-field">
                Address
                <input maxLength={500} onChange={(event) => setSupplierForm((current) => ({ ...current, address: event.target.value }))} value={supplierForm.address} />
              </label>
              <button className="production-primary-button" disabled={isSaving} type="submit">Save supplier</button>
            </form>
          </details>
        </div>
        <div className="production-supply-register-grid">
          <div>
            <h3>Material register</h3>
            {workspaceMaterials.length ? (
              <ul className="production-supply-compact-list">
                {workspaceMaterials.map((material) => (
                  <li key={material.id}>
                    <span><strong>{material.code}</strong> {material.name}</span>
                    <small>{material.category} · {material.unit}{material.active ? "" : " · Inactive"}</small>
                  </li>
                ))}
              </ul>
            ) : <p className="production-chart-empty">Add materials to begin purchasing stock.</p>}
          </div>
          <div>
            <h3>Supplier register</h3>
            {workspaceSuppliers.length ? (
              <ul className="production-supply-compact-list">
                {workspaceSuppliers.map((supplier) => (
                  <li key={supplier.id}>
                    <span><strong>{supplier.code}</strong> {supplier.name}</span>
                    <small>{supplier.contactPerson || supplier.email || supplier.phone || (supplier.active ? "Active" : "Inactive")}</small>
                  </li>
                ))}
              </ul>
            ) : <p className="production-chart-empty">Add suppliers to create purchase orders.</p>}
          </div>
        </div>
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">PROCUREMENT</span>
            <h2>Create purchase order</h2>
          </div>
          <span className="production-panel-total">{workspaceOrders.length} purchase orders</span>
        </div>
        <form className="production-planning-form" onSubmit={createPurchaseOrder}>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Supplier
              <select
                onChange={(event) => {
                  const supplierId = event.target.value;
                  setSelectedSupplierId(supplierId);
                  setSupplierEmail(
                    activeSuppliers.find((supplier) => supplier.id === supplierId)?.email ?? "",
                  );
                }}
                required
                value={selectedSupplierId}
              >
                <option value="">Select a supplier</option>
                {activeSuppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.code} — {supplier.name}</option>)}
              </select>
            </label>
            <label className="production-order-booking-field">
              Supplier email for this order
              <input
                autoComplete="email"
                maxLength={254}
                onChange={(event) => setSupplierEmail(event.target.value)}
                required
                type="email"
                value={supplierEmail}
              />
              <small>Saved to the supplier record and used for the email action.</small>
            </label>
            <label className="production-order-booking-field">
              Expected delivery
              <input onChange={(event) => setExpectedAt(event.target.value)} type="date" value={expectedAt} />
            </label>
          </div>
          {orderLines.map((line, index) => (
            <div className="production-order-booking-row" key={`purchase-line-${index}`}>
              <label className="production-order-booking-field">
                Material
                <select
                  onChange={(event) => setOrderLines((current) => current.map((entry, entryIndex) =>
                    entryIndex === index ? { ...entry, materialId: event.target.value } : entry,
                  ))}
                  required
                  value={line.materialId}
                >
                  <option value="">Select a material</option>
                  {activeMaterials.map((material) => <option key={material.id} value={material.id}>{material.code} — {material.name} ({material.unit})</option>)}
                </select>
              </label>
              <label className="production-order-booking-field">
                Order quantity
                <input min="0.001" onChange={(event) => setOrderLines((current) => current.map((entry, entryIndex) =>
                  entryIndex === index ? { ...entry, quantity: event.target.value } : entry,
                ))} required step="0.001" type="number" value={line.quantity} />
              </label>
            </div>
          ))}
          <div className="production-supply-form-actions">
            <button className="production-text-action" disabled={orderLines.length >= 50} onClick={() => setOrderLines((current) => [...current, { materialId: "", quantity: "" }])} type="button"><FiPlus aria-hidden="true" /> Add material line</button>
            <button className="production-primary-button" disabled={isSaving || !activeMaterials.length || !activeSuppliers.length} type="submit">
              {isSaving ? "Saving…" : "Create purchase order"}
            </button>
          </div>
          <label className="production-order-booking-field">
            Delivery terms
            <textarea
              maxLength={500}
              onChange={(event) => setDeliveryTerms(event.target.value)}
              placeholder="e.g. Delivered to company warehouse"
              rows={2}
              value={deliveryTerms}
            />
          </label>
          <label className="production-order-booking-field">
            Notes
            <input maxLength={1000} onChange={(event) => setOrderNotes(event.target.value)} value={orderNotes} />
          </label>
          {status && <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>{status}</p>}
          {(!activeMaterials.length || !activeSuppliers.length) && (
            <p className="production-chart-empty">Add at least one active material and supplier before creating a purchase order.</p>
          )}
        </form>
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">PURCHASE REGISTER</span>
            <h2>Purchase orders and receipts</h2>
          </div>
          <span className="production-panel-total">{workspaceOrders.length} orders</span>
        </div>
        {workspaceOrders.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table">
              <thead><tr><th scope="col">Order / Created by</th><th scope="col">Supplier</th><th scope="col">Materials</th><th scope="col">Status</th><th scope="col">Delivery</th><th scope="col">Action</th></tr></thead>
              <tbody>
                {workspaceOrders.map((purchaseOrder) => (
                  <Fragment key={purchaseOrder.id}>
                    <tr>
                      <td>
                        <strong>{purchaseOrder.orderNo}</strong>
                        <small>Created by {purchaseOrder.createdByName}</small>
                      </td>
                      <td>{purchaseOrder.supplier.name}</td>
                      <td className="production-schedule-notes">{purchaseOrder.lines.map((line) => `${line.material.name}: ${formatSupplyQuantity(line.receivedQty)}/${formatSupplyQuantity(line.orderedQty)} ${line.material.unit}`).join("; ")}</td>
                      <td><span className={`production-schedule-status status-${purchaseOrder.status.toLowerCase()}`}>{purchaseOrder.status.replaceAll("_", " ")}</span></td>
                      <td>
                        {purchaseOrder.expectedAt ? formatDate(purchaseOrder.expectedAt.slice(0, 10)) : "—"}
                        {purchaseOrder.deliveryTerms && <small>{purchaseOrder.deliveryTerms}</small>}
                      </td>
                      <td>
                        <div className="production-purchase-order-actions">
                          <a
                            className="production-table-action"
                            download={`${purchaseOrder.orderNo}.pdf`}
                            href={`/api/production/workspaces/${encodeURIComponent(workspaceId)}/purchase-orders/${encodeURIComponent(purchaseOrder.id)}/pdf`}
                          >
                            Download PDF
                          </a>
                          <button
                            className="production-table-action"
                            disabled={
                              !purchaseOrder.supplier.email ||
                              purchaseOrder.status === "CANCELLED" ||
                              sendingOrderId === purchaseOrder.id
                            }
                            onClick={() => void sendPurchaseOrderEmail(purchaseOrder)}
                            type="button"
                          >
                            {sendingOrderId === purchaseOrder.id
                              ? "Sending…"
                              : purchaseOrder.status === "CANCELLED"
                                ? "Cancelled order"
                                : purchaseOrder.supplier.email
                                ? "Email supplier"
                                : "Supplier email required"}
                          </button>
                          {purchaseOrder.status !== "RECEIVED" && purchaseOrder.status !== "CANCELLED" && (
                            <button
                              className="production-table-action"
                              onClick={() => openReceipt(purchaseOrder)}
                              type="button"
                            >
                              {purchaseOrder.status === "OPEN" ? "Receive goods" : "Receive more"}
                            </button>
                          )}
                        </div>
                        {purchaseOrderEmailStatus?.orderId === purchaseOrder.id && (
                          <small
                            aria-live="polite"
                            className={purchaseOrderEmailStatus.isError
                              ? "production-order-booking-error"
                              : "production-order-booking-status"}
                            role={purchaseOrderEmailStatus.isError ? "alert" : "status"}
                          >
                            {purchaseOrderEmailStatus.message}
                          </small>
                        )}
                      </td>
                    </tr>
                    {receivingOrderId === purchaseOrder.id && (
                      <tr>
                        <td colSpan={6}>
                          <form className="production-supply-receipt" onSubmit={(event) => receivePurchaseOrder(event, purchaseOrder)}>
                            <strong>Receive against {purchaseOrder.orderNo}</strong>
                            <div className="production-supply-receipt-lines">
                              {purchaseOrder.lines.map((line) => {
                                const outstanding = Math.max(0, Number(line.orderedQty) - Number(line.receivedQty));
                                return (
                                  <label className="production-order-booking-field" key={line.id}>
                                    {line.material.name} · {formatSupplyQuantity(line.receivedQty)}/{formatSupplyQuantity(line.orderedQty)} {line.material.unit}
                                    <input
                                      max={outstanding}
                                      min="0.001"
                                      onChange={(event) => setReceiptQuantities((current) => ({ ...current, [line.id]: event.target.value }))}
                                      placeholder={`Outstanding ${formatSupplyQuantity(String(outstanding))}`}
                                      required={false}
                                      step="0.001"
                                      type="number"
                                      value={receiptQuantities[line.id] ?? ""}
                                    />
                                  </label>
                                );
                              })}
                            </div>
                            <div className="production-order-booking-actions">
                              <button className="production-primary-button" disabled={isSaving} type="submit">{isSaving ? "Receiving…" : "Post goods receipt"}</button>
                              <button className="production-text-action" onClick={() => setReceivingOrderId("")} type="button">Cancel</button>
                            </div>
                          </form>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="production-empty-state"><span className="production-empty-mark" aria-hidden="true"><FiShoppingCart /></span><h3>No purchase orders</h3><p>Create a purchase order to start tracking procurement and goods received.</p></div>}
      </section>
    </>
  );
}

function InventoryBoard({
  workspaces,
  jobs,
  materials,
  stockMovements,
  preferredWorkspaceId,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  jobs: ProductionDashboardJob[];
  materials: ProductionDashboardMaterial[];
  stockMovements: ProductionDashboardStockMovement[];
  preferredWorkspaceId: string;
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const workspaceMaterials = materials.filter((material) => material.workspaceId === workspaceId);
  const activeMaterials = workspaceMaterials.filter((material) => material.active);
  const workspaceJobs = jobs.filter((job) => job.workspaceId === workspaceId);
  const workspaceMovements = stockMovements.filter((movement) => movement.workspaceId === workspaceId);
  const wipMovements = workspaceMovements.filter((movement) => movement.type === "ISSUE" && movement.jobId);
  const [type, setType] = useState<"ISSUE" | "ADJUSTMENT">("ISSUE");
  const [materialId, setMaterialId] = useState("");
  const [jobId, setJobId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);

  const changeWorkspace = (nextWorkspaceId: string) => {
    setWorkspaceId(nextWorkspaceId);
    setMaterialId("");
    setJobId("");
    setQuantity("");
    setStatus("");
  };

  const postMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/inventory/movements`,
        {
          method: "POST",
          body: JSON.stringify({ type, materialId, jobId, quantity, notes }),
        },
      );
      setQuantity("");
      setNotes("");
      setStatus(type === "ISSUE" ? "Material issued to the job." : "Inventory adjustment posted.");
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">RAW MATERIAL STOCK</span>
            <h2>Inventory on hand</h2>
          </div>
          {workspaces.length > 1 && (
            <label className="production-workspace-filter">
              <span>Workspace</span>
              <select onChange={(event) => changeWorkspace(event.target.value)} value={workspaceId}>
                {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
              </select>
            </label>
          )}
        </div>
        {workspaceMaterials.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table">
              <thead><tr><th scope="col">Material</th><th scope="col">Category</th><th scope="col">On hand</th><th scope="col">Reorder point</th><th scope="col">Stock level</th></tr></thead>
              <tbody>
                {workspaceMaterials.map((material) => {
                  const lowStock = material.active &&
                    Number(material.reorderPoint) > 0 &&
                    Number(material.onHand) <= Number(material.reorderPoint);
                  return (
                    <tr key={material.id}>
                      <td><strong>{material.code}</strong><small>{material.name}</small></td>
                      <td>{material.category}</td>
                      <td>{formatSupplyQuantity(material.onHand)} {material.unit}</td>
                      <td>{formatSupplyQuantity(material.reorderPoint)} {material.unit}</td>
                      <td>
                        <span className={`production-schedule-status${lowStock ? " status-on_hold" : material.active ? " status-completed" : ""}`}>
                          {!material.active ? "INACTIVE" : lowStock ? "REORDER" : "IN STOCK"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <div className="production-empty-state"><span className="production-empty-mark" aria-hidden="true"><FiPackage /></span><h3>No materials registered</h3><p>Create materials and purchase orders in Procurement to start tracking stock.</p></div>}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">STORE TRANSACTION</span>
            <h2>Issue to job or adjust stock</h2>
          </div>
        </div>
        <form className="production-planning-form" onSubmit={postMovement}>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Movement
              <select
                onChange={(event) => {
                  const movementType = event.currentTarget.value;
                  if (movementType === "ISSUE" || movementType === "ADJUSTMENT") {
                    setType(movementType);
                  }
                }}
                value={type}
              >
                <option value="ISSUE">Issue to job</option>
                <option value="ADJUSTMENT">Stock adjustment</option>
              </select>
            </label>
            <label className="production-order-booking-field">
              Material
              <select onChange={(event) => setMaterialId(event.target.value)} required value={materialId}>
                <option value="">Select a material</option>
                {activeMaterials.map((material) => <option key={material.id} value={material.id}>{material.code} — {material.name} ({material.unit})</option>)}
              </select>
            </label>
          </div>
          <div className="production-order-booking-row">
            {type === "ISSUE" && (
              <label className="production-order-booking-field">
                Job sheet
                <select onChange={(event) => setJobId(event.target.value)} required value={jobId}>
                  <option value="">Select a job</option>
                  {workspaceJobs.map((job) => <option key={job.id} value={job.id}>{job.jobNo || "Unnumbered"} — {job.jobName || job.customer || "Untitled job"}</option>)}
                </select>
              </label>
            )}
            <label className="production-order-booking-field">
              {type === "ISSUE" ? `Quantity to issue (${activeMaterials.find((material) => material.id === materialId)?.unit ?? "unit"})` : "Adjustment (+/-)"}
              <input
                min={type === "ISSUE" ? "0.001" : undefined}
                onChange={(event) => setQuantity(event.target.value)}
                placeholder={type === "ADJUSTMENT" ? "e.g. 10 or -2.5" : ""}
                required
                step="0.001"
                type="number"
                value={quantity}
              />
            </label>
          </div>
          <label className="production-order-booking-field">
            {type === "ADJUSTMENT" ? "Reason for adjustment" : "Notes"}
            <input maxLength={500} onChange={(event) => setNotes(event.target.value)} required={type === "ADJUSTMENT"} value={notes} />
          </label>
          {status && <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>{status}</p>}
          <div className="production-order-booking-actions">
            <button className="production-primary-button" disabled={isSaving || !activeMaterials.length || (type === "ISSUE" && !workspaceJobs.length)} type="submit">
              {isSaving ? "Posting…" : type === "ISSUE" ? "Issue material to job" : "Post adjustment"}
            </button>
          </div>
        </form>
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">WORK IN PROGRESS</span>
            <h2>Materials issued to jobs</h2>
          </div>
          <span className="production-panel-total">{wipMovements.length} issues</span>
        </div>
        {wipMovements.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table">
              <thead><tr><th scope="col">Date</th><th scope="col">Job sheet</th><th scope="col">Material</th><th scope="col">Issued</th><th scope="col">Notes</th></tr></thead>
              <tbody>
                {wipMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{formatScheduleDate(movement.createdAt)}</td>
                    <td><strong>{movement.jobNo || "—"}</strong></td>
                    <td>{movement.material.code} — {movement.material.name}</td>
                    <td>{formatSupplyQuantity(String(Math.abs(Number(movement.quantity))))} {movement.material.unit}</td>
                    <td className="production-schedule-notes">{movement.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="production-chart-empty">Job-linked material issues will appear here as work moves into production.</p>}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">STOCK LEDGER</span>
            <h2>Recent material movements</h2>
          </div>
          <span className="production-panel-total">{workspaceMovements.length} movements</span>
        </div>
        {workspaceMovements.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table">
              <thead><tr><th scope="col">Date</th><th scope="col">Movement</th><th scope="col">Material</th><th scope="col">Quantity</th><th scope="col">Reference</th><th scope="col">Notes</th></tr></thead>
              <tbody>
                {workspaceMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{formatScheduleDate(movement.createdAt)}</td>
                    <td>{movement.type}</td>
                    <td>{movement.material.code} — {movement.material.name}</td>
                    <td>{formatSupplyQuantity(movement.quantity)} {movement.material.unit}</td>
                    <td>{movement.reference || movement.jobNo || "—"}</td>
                    <td className="production-schedule-notes">{movement.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="production-chart-empty">Receipts, job issues, and adjustments will appear in the ledger.</p>}
      </section>
    </>
  );
}

function PaperReelBoard({
  workspaces,
  jobs,
  materials,
  suppliers,
  purchaseOrders,
  paperReels,
  reelMovements,
  preferredWorkspaceId,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  jobs: ProductionDashboardJob[];
  materials: ProductionDashboardMaterial[];
  suppliers: ProductionDashboardSupplier[];
  purchaseOrders: ProductionDashboardPurchaseOrder[];
  paperReels: ProductionDashboardPaperReel[];
  reelMovements: ProductionDashboardReelMovement[];
  preferredWorkspaceId: string;
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const [reelDraft, setReelDraft] = useState({
    materialId: "",
    supplierId: "",
    purchaseOrderLineId: "",
    batchNo: "",
    widthMm: "",
    gsm: "",
    weightKg: "",
    storageLocation: "",
    notes: "",
  });
  const [selectedReelId, setSelectedReelId] = useState("");
  const [movementAction, setMovementAction] = useState<
    "ISSUE" | "RETURN" | "REMNANT" | "ADJUSTMENT"
  >("ISSUE");
  const [movementForm, setMovementForm] = useState({
    quantityKg: "",
    jobId: "",
    widthMm: "",
    storageLocation: "",
    notes: "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);

  const workspaceMaterials = materials.filter(
    (material) => material.workspaceId === workspaceId,
  );
  const paperMaterials = workspaceMaterials.filter(
    (material) =>
      material.active &&
      material.category === "PAPER" &&
      material.unit === "kg",
  );
  const paperMaterialsWithoutKgUnit = workspaceMaterials.filter(
    (material) =>
      material.active &&
      material.category === "PAPER" &&
      material.unit !== "kg",
  );
  const workspaceSuppliers = suppliers.filter(
    (supplier) => supplier.workspaceId === workspaceId && supplier.active,
  );
  const workspaceJobs = jobs.filter((job) => job.workspaceId === workspaceId);
  const workspaceReels = paperReels.filter(
    (reel) => reel.workspaceId === workspaceId,
  );
  const workspaceMovements = reelMovements.filter(
    (movement) => movement.workspaceId === workspaceId,
  );
  const selectedReel = workspaceReels.find((reel) => reel.id === selectedReelId);
  const paperMaterialIds = new Set(paperMaterials.map((material) => material.id));
  const receivedPaperOrderLines = purchaseOrders
    .filter((order) =>
      order.workspaceId === workspaceId &&
      order.status !== "CANCELLED",
    )
    .flatMap((order) => order.lines
      .filter((line) =>
        paperMaterialIds.has(line.material.id) &&
        Number(line.receivedQty) > 0,
      )
      .map((line) => ({ ...line, orderNo: order.orderNo, supplier: order.supplier })));
  const trackedWeightByMaterial = workspaceReels.reduce((totals, reel) => {
    totals.set(
      reel.materialId,
      (totals.get(reel.materialId) ?? 0) + Number(reel.availableWeightKg),
    );
    return totals;
  }, new Map<string, number>());
  const selectedMaterial = workspaceMaterials.find(
    (material) => material.id === reelDraft.materialId,
  );
  const unregisteredWeight = selectedMaterial
    ? Math.max(0, Number(selectedMaterial.onHand) - (trackedWeightByMaterial.get(selectedMaterial.id) ?? 0))
    : 0;
  const selectedPurchaseLine = receivedPaperOrderLines.find(
    (line) => line.id === reelDraft.purchaseOrderLineId,
  );
  const registeredOrderLineWeight = selectedPurchaseLine
    ? workspaceReels
      .filter((reel) =>
        reel.purchaseOrderLineId === selectedPurchaseLine.id &&
        !reel.parentReelId,
      )
      .reduce((total, reel) => total + Number(reel.receivedWeightKg), 0)
    : 0;
  const unregisteredOrderLineWeight = selectedPurchaseLine
    ? Math.max(0, Number(selectedPurchaseLine.receivedQty) - registeredOrderLineWeight)
    : Number.POSITIVE_INFINITY;
  const registrationLimit = Math.min(unregisteredWeight, unregisteredOrderLineWeight);

  const changeWorkspace = (nextWorkspaceId: string) => {
    setWorkspaceId(nextWorkspaceId);
    setReelDraft({
      materialId: "",
      supplierId: "",
      purchaseOrderLineId: "",
      batchNo: "",
      widthMm: "",
      gsm: "",
      weightKg: "",
      storageLocation: "",
      notes: "",
    });
    setSelectedReelId("");
    setStatus("");
    setHasError(false);
  };

  const registerReel = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/reels`,
        {
          method: "POST",
          body: JSON.stringify({ ...reelDraft, parentReelId: "" }),
        },
      );
      const reel = isRecord(result.reel) ? result.reel : null;
      setStatus(
        typeof reel?.reelNo === "string"
          ? `Reel ${reel.reelNo} registered with its batch and barcode.`
          : "Paper reel registered.",
      );
      setReelDraft((current) => ({
        ...current,
        purchaseOrderLineId: "",
        weightKg: "",
        notes: "",
      }));
      onSaved();
    } catch (error) {
      setStatus(`Could not register reel: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const postReelMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedReel) return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/reels/${encodeURIComponent(selectedReel.id)}/movements`,
        { method: "POST", body: JSON.stringify({ action: movementAction, ...movementForm }) },
      );
      if (movementAction === "REMNANT" && isRecord(result.child) && typeof result.child.reelNo === "string") {
        notifyToast(`Remnant ${result.child.reelNo} created and linked to ${selectedReel.reelNo}.`);
      } else {
        setStatus(
          movementAction === "ISSUE"
            ? `${movementForm.quantityKg} kg issued from ${selectedReel.reelNo} to the job.`
            : movementAction === "RETURN"
              ? `Paper returned to ${selectedReel.reelNo}.`
              : "Reel stock adjustment posted.",
        );
      }
      setSelectedReelId("");
      setMovementForm({
        quantityKg: "",
        jobId: "",
        widthMm: "",
        storageLocation: "",
        notes: "",
      });
      onSaved();
    } catch (error) {
      setStatus(`Could not post reel movement: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const openMovement = (
    reel: ProductionDashboardPaperReel,
    action: "ISSUE" | "RETURN" | "REMNANT" | "ADJUSTMENT",
  ) => {
    setSelectedReelId(reel.id);
    setMovementAction(action);
    setMovementForm({
      quantityKg: "",
      jobId: "",
      widthMm: action === "REMNANT" ? reel.widthMm : "",
      storageLocation: reel.storageLocation,
      notes: "",
    });
    setStatus("");
    setHasError(false);
  };

  return (
    <>
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">PAPER INVENTORY</span>
            <h2>Paper reel register</h2>
          </div>
          {workspaces.length > 1 && (
            <label className="production-workspace-filter">
              <span>Workspace</span>
              <select onChange={(event) => changeWorkspace(event.target.value)} value={workspaceId}>
                {workspaces.map((workspace) => <option key={workspace.id} value={workspace.id}>{workspace.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <p className="production-reel-explainer">
          Register reels against received paper stock. Registration does not add stock a second time; issues and returns update both the reel and material ledgers.
        </p>
        {paperMaterialsWithoutKgUnit.length > 0 && (
          <p className="production-reel-stock-note" role="note">
            Reel tracking is limited to paper materials stocked in kilograms. {paperMaterialsWithoutKgUnit.length} paper material(s) with other units are excluded until their stock is safely reconciled in kg.
          </p>
        )}
        <form className="production-reel-form" onSubmit={registerReel}>
          <div className="production-reel-form-grid">
            <label className="production-order-booking-field">
              <span>Paper grade</span>
              <select
                onChange={(event) => setReelDraft((current) => ({
                  ...current,
                  materialId: event.target.value,
                  purchaseOrderLineId: "",
                  supplierId: "",
                }))}
                required
                value={reelDraft.materialId}
              >
                <option value="">Select paper material</option>
                {paperMaterials.map((material) => (
                  <option key={material.id} value={material.id}>{material.code} · {material.name}</option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Received purchase-order line (optional)</span>
              <select
                onChange={(event) => {
                  const line = receivedPaperOrderLines.find((candidate) => candidate.id === event.target.value);
                  setReelDraft((current) => ({
                    ...current,
                    purchaseOrderLineId: event.target.value,
                    materialId: line?.material.id ?? current.materialId,
                    supplierId: line?.supplier.id ?? current.supplierId,
                  }));
                }}
                value={reelDraft.purchaseOrderLineId}
              >
                <option value="">Register against unassigned stock</option>
                {receivedPaperOrderLines.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.orderNo} · {line.material.code} · {formatSupplyQuantity(line.receivedQty)} {line.material.unit} received
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Supplier</span>
              <select
                onChange={(event) => setReelDraft((current) => ({ ...current, supplierId: event.target.value }))}
                value={reelDraft.supplierId}
              >
                <option value="">No supplier recorded</option>
                {workspaceSuppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.code} · {supplier.name}</option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Supplier batch / paper lot</span>
              <input
                maxLength={80}
                onChange={(event) => setReelDraft((current) => ({ ...current, batchNo: event.target.value }))}
                required
                value={reelDraft.batchNo}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Reel width (mm)</span>
              <input
                max="3000"
                min="1"
                onChange={(event) => setReelDraft((current) => ({ ...current, widthMm: event.target.value }))}
                required
                step="0.01"
                type="number"
                value={reelDraft.widthMm}
              />
            </label>
            <label className="production-order-booking-field">
              <span>GSM</span>
              <input
                max="5000"
                min="1"
                onChange={(event) => setReelDraft((current) => ({ ...current, gsm: event.target.value }))}
                required
                step="0.001"
                type="number"
                value={reelDraft.gsm}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Reel weight (kg)</span>
              <input
                max={Number.isFinite(registrationLimit) ? registrationLimit : 1000000}
                min="0.001"
                onChange={(event) => setReelDraft((current) => ({ ...current, weightKg: event.target.value }))}
                required
                step="0.001"
                type="number"
                value={reelDraft.weightKg}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Storage bay / location</span>
              <input
                maxLength={120}
                onChange={(event) => setReelDraft((current) => ({ ...current, storageLocation: event.target.value }))}
                value={reelDraft.storageLocation}
              />
            </label>
          </div>
          {selectedMaterial && (
            <p className="production-reel-stock-note">
              {formatSupplyQuantity(String(unregisteredWeight))} {selectedMaterial.unit} available to register against {selectedMaterial.name}.
              {selectedPurchaseLine && ` This PO line has ${formatSupplyQuantity(String(unregisteredOrderLineWeight))} ${selectedMaterial.unit} not yet assigned to reels.`}
            </p>
          )}
          <label className="production-order-booking-field">
            <span>Receipt notes</span>
            <textarea
              maxLength={500}
              onChange={(event) => setReelDraft((current) => ({ ...current, notes: event.target.value }))}
              value={reelDraft.notes}
            />
          </label>
          <div className="production-supply-form-actions">
            <span>A unique reel number and machine-readable barcode are generated automatically.</span>
            <button
              className="production-primary-button"
              disabled={isSaving || !paperMaterials.length}
              type="submit"
            >
              {isSaving ? "Registering…" : "Register paper reel"}
            </button>
          </div>
        </form>
        {status && <p className="production-quote-message" role={hasError ? "alert" : "status"}>{status}</p>}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">REEL AND BATCH TRACEABILITY</span>
            <h2>Available paper reels</h2>
          </div>
          <span className="production-panel-total">
            {workspaceReels.filter((reel) => Number(reel.availableWeightKg) > 0).length} active · {formatSupplyQuantity(String(workspaceReels.reduce((total, reel) => total + Number(reel.availableWeightKg), 0)))} kg
          </span>
        </div>
        {workspaceReels.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table production-reel-table">
              <thead>
                <tr>
                  <th>Reel / barcode</th>
                  <th>Paper grade / batch</th>
                  <th>Width / GSM</th>
                  <th className="production-number-cell">Available / received</th>
                  <th>Supplier / PO</th>
                  <th>Parent / location</th>
                  <th>Status</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {workspaceReels.map((reel) => (
                  <tr key={reel.id}>
                    <td>
                      <strong>{reel.reelNo}</strong>
                      <small className="production-reel-barcode">{reel.barcode}</small>
                    </td>
                    <td>
                      {reel.material.code} · {reel.material.name}
                      <small>{reel.batchNo || "No batch recorded"}</small>
                    </td>
                    <td>{formatSupplyQuantity(reel.widthMm)} mm · {formatSupplyQuantity(reel.gsm)} GSM</td>
                    <td className="production-number-cell">
                      {formatSupplyQuantity(reel.availableWeightKg)} / {formatSupplyQuantity(reel.receivedWeightKg)} kg
                    </td>
                    <td>{reel.supplier?.name || "—"}<small>{reel.purchaseOrderNo || "No PO reference"}</small></td>
                    <td>{reel.parentReel?.reelNo || "—"}<small>{reel.storageLocation || "No location"}</small></td>
                    <td>
                      <span className={`production-schedule-status${reel.status === "AVAILABLE" ? " status-completed" : ""}`}>
                        {reel.status}
                      </span>
                    </td>
                    <td>
                      {reel.status !== "QUARANTINED" && Number(reel.availableWeightKg) > 0 ? (
                        <div className="production-reel-row-actions">
                          <button className="production-table-action" onClick={() => openMovement(reel, "ISSUE")} type="button">Issue</button>
                          <button className="production-table-action" onClick={() => openMovement(reel, "REMNANT")} type="button">Split remnant</button>
                          <button className="production-table-action" onClick={() => openMovement(reel, "ADJUSTMENT")} type="button">Adjust</button>
                          <button className="production-table-action" onClick={() => openMovement(reel, "RETURN")} type="button">Return from job</button>
                        </div>
                      ) : reel.status !== "QUARANTINED" ? (
                        <button className="production-table-action" onClick={() => openMovement(reel, "RETURN")} type="button">Return from job</button>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiLayers /></span>
            <h3>No paper reels registered</h3>
            <p>Receive paper through Procurement, then register its reel, grade, width, GSM, batch, supplier, and location.</p>
          </div>
        )}
        {selectedReel && (
          <form className="production-reel-movement-form" onSubmit={postReelMovement}>
            <div className="production-quote-form-heading">
              <div>
                <h3>
                  {movementAction === "ISSUE" ? "Issue reel to job"
                    : movementAction === "RETURN" ? "Return paper from job"
                      : movementAction === "REMNANT" ? "Split a remnant"
                        : "Adjust reel weight"}
                </h3>
                <p>{selectedReel.reelNo} · {selectedReel.material.name} · {formatSupplyQuantity(selectedReel.availableWeightKg)} kg available</p>
              </div>
              <button className="production-table-action" onClick={() => setSelectedReelId("")} type="button">Cancel</button>
            </div>
            <div className="production-reel-movement-grid">
              {movementAction !== "ADJUSTMENT" && (
                <label className="production-order-booking-field">
                  <span>{movementAction === "REMNANT" ? "Remnant weight (kg)" : `${movementAction === "ISSUE" ? "Issue" : "Return"} weight (kg)`}</span>
                  <input
                    max={movementAction === "RETURN"
                      ? Number(selectedReel.receivedWeightKg) - Number(selectedReel.availableWeightKg)
                      : Number(selectedReel.availableWeightKg)}
                    min="0.001"
                    onChange={(event) => setMovementForm((current) => ({ ...current, quantityKg: event.target.value }))}
                    required
                    step="0.001"
                    type="number"
                    value={movementForm.quantityKg}
                  />
                </label>
              )}
              {movementAction === "ADJUSTMENT" && (
                <label className="production-order-booking-field">
                  <span>Weight adjustment (+/- kg)</span>
                  <input
                    onChange={(event) => setMovementForm((current) => ({ ...current, quantityKg: event.target.value }))}
                    required
                    step="0.001"
                    type="number"
                    value={movementForm.quantityKg}
                  />
                </label>
              )}
              {(movementAction === "ISSUE" || movementAction === "RETURN") && (
                <label className="production-order-booking-field">
                  <span>Job sheet</span>
                  <select
                    onChange={(event) => setMovementForm((current) => ({ ...current, jobId: event.target.value }))}
                    required
                    value={movementForm.jobId}
                  >
                    <option value="">Select a job</option>
                    {workspaceJobs.map((job) => (
                      <option key={job.id} value={job.id}>{job.jobNo || "Unnumbered"} · {job.jobName || job.customer}</option>
                    ))}
                  </select>
                </label>
              )}
              {movementAction === "REMNANT" && (
                <label className="production-order-booking-field">
                  <span>Remnant width (mm)</span>
                  <input
                    max={Number(selectedReel.widthMm)}
                    min="1"
                    onChange={(event) => setMovementForm((current) => ({ ...current, widthMm: event.target.value }))}
                    required
                    step="0.01"
                    type="number"
                    value={movementForm.widthMm}
                  />
                </label>
              )}
              {movementAction === "REMNANT" && (
                <label className="production-order-booking-field">
                  <span>Remnant storage location</span>
                  <input
                    maxLength={120}
                    onChange={(event) => setMovementForm((current) => ({ ...current, storageLocation: event.target.value }))}
                    value={movementForm.storageLocation}
                  />
                </label>
              )}
            </div>
            <label className="production-order-booking-field">
              <span>{movementAction === "ADJUSTMENT" ? "Reason (required)" : "Movement notes"}</span>
              <textarea
                maxLength={500}
                onChange={(event) => setMovementForm((current) => ({ ...current, notes: event.target.value }))}
                required={movementAction === "ADJUSTMENT"}
                value={movementForm.notes}
              />
            </label>
            <div className="production-supply-form-actions">
              <span>Reel actions are recorded in the batch ledger; job issues and returns also update paper stock.</span>
              <button className="production-primary-button" disabled={isSaving} type="submit">
                {isSaving ? "Posting…" : movementAction === "ISSUE" ? "Issue paper"
                  : movementAction === "RETURN" ? "Return paper"
                    : movementAction === "REMNANT" ? "Create remnant reel"
                      : "Post adjustment"}
              </button>
            </div>
          </form>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">REEL MOVEMENT HISTORY</span>
            <h2>Paper-to-job traceability</h2>
          </div>
          <span className="production-panel-total">Latest {Math.min(workspaceMovements.length, 100)} movements</span>
        </div>
        {workspaceMovements.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table">
              <thead>
                <tr><th>Date</th><th>Reel</th><th>Movement</th><th>Related reel / job</th><th>Weight delta</th><th>Operator / notes</th></tr>
              </thead>
              <tbody>
                {workspaceMovements.slice(0, 100).map((movement) => (
                  <tr key={movement.id}>
                    <td>{formatScheduleDate(movement.createdAt)}</td>
                    <td><strong>{movement.reelNo}</strong></td>
                    <td>{movement.type.replaceAll("_", " ")}</td>
                    <td>{movement.relatedReelNo || movement.jobNo || "—"}<small>{movement.jobName}</small></td>
                    <td>{Number(movement.deltaKg) > 0 ? "+" : ""}{formatSupplyQuantity(movement.deltaKg)} kg</td>
                    <td>{movement.createdByName}<small>{movement.notes || "—"}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="production-chart-empty">Reel registration, job issues, returns, and remnant splits will appear in the traceability ledger.</p>
        )}
      </section>
    </>
  );
}

function JobFlagControl({
  job,
  canFlag,
  canResolve,
  onChanged,
}: {
  job: ProductionDashboardJob;
  canFlag: boolean;
  canResolve: boolean;
  onChanged?: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [reason, setReason] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const reasonInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isEditing && !dialog.open) {
      dialog.showModal();
      reasonInputRef.current?.focus();
    } else if (!isEditing && dialog.open) {
      dialog.close();
    }
  }, [isEditing]);

  const openFlagDialog = () => {
    setReason("");
    setStatus("");
    setHasError(false);
    setIsEditing(true);
  };

  const closeFlagDialog = () => {
    setIsEditing(false);
    setStatus("");
    setHasError(false);
  };

  const submitFlag = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(`/api/production/jobs/${encodeURIComponent(job.id)}/flag`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setReason("");
      setIsEditing(false);
      notifyToast("Job flagged.");
      onChanged?.();
    } catch (error) {
      console.error("Could not flag the production job:", error);
      setStatus(`Could not flag job: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const resolveFlag = async () => {
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(`/api/production/jobs/${encodeURIComponent(job.id)}/flag`, {
        method: "PATCH",
      });
      notifyToast("Job flag cleared.");
      onChanged?.();
    } catch (error) {
      console.error("Could not clear the production job flag:", error);
      setStatus(`Could not clear flag: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="production-job-flag">
      {job.flag ? (
        <>
          <strong className="production-job-flag-status">
            <FiFlag aria-hidden="true" focusable="false" />
            Flagged
          </strong>
          <small>{job.flag.reason}</small>
          {canResolve && (
            <button
              className="production-table-action"
              disabled={isSaving}
              onClick={resolveFlag}
              type="button"
            >
              {isSaving ? "Clearing…" : "Clear flag"}
            </button>
          )}
        </>
      ) : canFlag ? (
        <button
          aria-controls={`flag-dialog-${job.id}`}
          aria-haspopup="dialog"
          aria-label={`Flag job ${job.jobNo || ""}`.trim()}
          className="production-job-flag-trigger"
          onClick={openFlagDialog}
          title="Flag job"
          type="button"
        >
          <FiFlag aria-hidden="true" focusable="false" />
        </button>
      ) : (
        <span
          aria-label="Not flagged"
          className="production-job-flag-clear-icon"
          title="Not flagged"
        >
          <FiFlag aria-hidden="true" focusable="false" />
        </span>
      )}
      {canFlag && (
        <dialog
          aria-labelledby={`flag-dialog-title-${job.id}`}
          className="production-flag-dialog"
          id={`flag-dialog-${job.id}`}
          onCancel={(event) => {
            event.preventDefault();
            closeFlagDialog();
          }}
          onClose={() => {
            if (isEditing) closeFlagDialog();
          }}
          ref={dialogRef}
        >
          <form onSubmit={submitFlag}>
            <div className="production-flag-dialog-heading">
              <span className="production-panel-kicker">JOB FLAG</span>
              <h2 id={`flag-dialog-title-${job.id}`}>Flag job</h2>
              <p>{[job.jobNo, job.jobName].filter(Boolean).join(" · ")}</p>
            </div>
            <label htmlFor={`flag-reason-${job.id}`}>Reason</label>
            <textarea
              ref={reasonInputRef}
              id={`flag-reason-${job.id}`}
              maxLength={MAX_PRODUCTION_JOB_FLAG_REASON_LENGTH}
              onChange={(event) => setReason(event.currentTarget.value)}
              placeholder="Describe the issue with this job"
              required
              value={reason}
            />
            {status && (
              <small aria-live="polite" role={hasError ? "alert" : "status"}>
                {status}
              </small>
            )}
            <div className="production-flag-dialog-actions">
              <button className="production-primary-button" disabled={isSaving} type="submit">
                {isSaving ? "Submitting…" : "Submit flag"}
              </button>
              <button
                className="production-text-action"
                disabled={isSaving}
                onClick={closeFlagDialog}
                type="button"
              >
                Cancel
              </button>
            </div>
          </form>
        </dialog>
      )}
      {!isEditing && status && (
        <small aria-live="polite" role={hasError ? "alert" : "status"}>{status}</small>
      )}
    </div>
  );
}

function ProductArtworkHistory({
  workspaceId,
  itemId,
  artworkVersionFormat,
}: {
  workspaceId: string;
  itemId: string;
  artworkVersionFormat: string;
}) {
  const [versions, setVersions] = useState<ProductionDashboardAttachment[] | null>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const toggleVersions = async () => {
    if (versions) {
      setShowVersions((current) => !current);
      return;
    }

    setShowVersions(true);
    setIsLoading(true);
    setError("");
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(itemId)}/artwork`,
        { method: "GET" },
      );
      if (
        !Array.isArray(result.attachments) ||
        !result.attachments.every(isProductionDashboardAttachment)
      ) {
        throw new Error("The server returned an invalid artwork history.");
      }
      setVersions(result.attachments);
    } catch (loadError) {
      console.error("Could not load product artwork history:", loadError);
      setError(loadError instanceof Error ? loadError.message : "Could not load artwork history.");
      setShowVersions(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="production-artwork-product-history">
      <button
        aria-expanded={showVersions}
        className="production-text-action"
        disabled={isLoading}
        onClick={() => void toggleVersions()}
        type="button"
      >
        {isLoading ? "Loading…" : showVersions ? "Hide versions" : "View versions"}
      </button>
      {error && <small aria-live="polite" role="alert">{error}</small>}
      {showVersions && versions && (
        versions.length ? (
          <ol className="production-artwork-version-list">
            {versions.map((attachment) => {
              const fileUrl = `/api/production/artwork/${encodeURIComponent(attachment.id)}`;
              const canPreview = ["application/pdf", "image/jpeg", "image/png", "image/svg+xml"]
                .includes(attachment.contentType);
              return (
                <li key={attachment.id}>
                  <span>
                    <strong>Artwork name: {attachment.originalName}</strong>
                    <small>Version: {formatProductionArtworkVersion(attachment.version, artworkVersionFormat)}</small>
                    <small>Date: {new Date(attachment.createdAt).toLocaleString()}</small>
                    <small className="production-artwork-revision-comment">
                      Revision comments: {attachment.revisionComment || "—"}
                    </small>
                  </span>
                  <a
                    href={canPreview ? `${fileUrl}?preview=1` : fileUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {canPreview ? "View" : "Download"}
                  </a>
                </li>
              );
            })}
          </ol>
        ) : (
          <small>No artwork versions saved.</small>
        )
      )}
    </div>
  );
}

function ArtworkHistoryDialog({
  job,
  artworkVersionFormat,
  onClose,
  onUploadRevision,
}: {
  job: ProductionDashboardJob | null;
  artworkVersionFormat: string;
  onClose: () => void;
  onUploadRevision: (job: ProductionDashboardJob) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [history, setHistory] = useState<{
    jobId: string;
    attachments: ProductionDashboardAttachment[];
    error: string;
  } | null>(null);
  const currentHistory = job && history?.jobId === job.id ? history : null;
  const isLoading = Boolean(job && !currentHistory);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (job && !dialog.open) dialog.showModal();
    if (!job && dialog.open) dialog.close();
  }, [job]);

  useEffect(() => {
    if (!job) return;
    let active = true;
    requestProductionJson(
      `/api/production/jobs/${encodeURIComponent(job.id)}/artwork`,
      { method: "GET" },
    )
      .then((result) => {
        if (
          !Array.isArray(result.attachments) ||
          !result.attachments.every(isProductionDashboardAttachment)
        ) {
          throw new Error("The server returned an invalid artwork history.");
        }
        if (active) {
          setHistory({
            jobId: job.id,
            attachments: result.attachments,
            error: "",
          });
        }
      })
      .catch((loadError) => {
        if (!active) return;
        console.error("Could not load artwork history for the selected job:", loadError);
        setHistory({
          jobId: job.id,
          attachments: [],
          error: loadError instanceof Error ? loadError.message : "Could not load artwork history.",
        });
      });

    return () => {
      active = false;
    };
  }, [job]);

  const attachments = currentHistory?.attachments ?? [];
  const currentArtwork = attachments[0] ?? null;
  const previousVersions = attachments.slice(1);

  return (
    <dialog
      aria-labelledby="production-artwork-history-title"
      className="production-artwork-history-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      ref={dialogRef}
    >
      <div>
        <header className="production-artwork-history-heading">
          <div>
            <span className="production-panel-kicker">ARTWORK HISTORY</span>
            <h2 id="production-artwork-history-title">
              {job?.jobName || job?.jobNo || "Artwork"}
            </h2>
            {job?.jobNo && job.jobName && <p>{job.jobNo}</p>}
          </div>
          <div className="production-artwork-history-actions">
            <button
              className="production-primary-button"
              disabled={!job}
              onClick={() => {
                if (job) onUploadRevision(job);
              }}
              type="button"
            >
              <FiPlus aria-hidden="true" />
              Upload revision
            </button>
            <button
              aria-label="Close artwork history"
              className="production-table-action"
              onClick={onClose}
              type="button"
            >
              <FiX aria-hidden="true" />
            </button>
          </div>
        </header>
        {isLoading ? (
          <p className="production-quote-message" role="status">Loading artwork history…</p>
        ) : currentHistory?.error ? (
          <p className="production-order-booking-error" role="alert">{currentHistory.error}</p>
        ) : currentArtwork ? (
          <>
            <article className="production-artwork-current-version">
              <h3>Latest artwork version</h3>
              <dl className="production-artwork-version-details">
                <div>
                  <dt>Artwork name</dt>
                  <dd>{currentArtwork.originalName}</dd>
                </div>
                <div>
                  <dt>Version</dt>
                  <dd>{formatProductionArtworkVersion(currentArtwork.version, artworkVersionFormat)}</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>{new Date(currentArtwork.createdAt).toLocaleString()}</dd>
                </div>
                <div>
                  <dt>Revision comments</dt>
                  <dd>{currentArtwork.revisionComment || "—"}</dd>
                </div>
              </dl>
              {(() => {
                const fileUrl = `/api/production/artwork/${encodeURIComponent(currentArtwork.id)}`;
                const canPreview = ["application/pdf", "image/jpeg", "image/png", "image/svg+xml"]
                  .includes(currentArtwork.contentType);
                return (
                  <a
                    className="production-artwork-current-version-link"
                    href={canPreview ? `${fileUrl}?preview=1` : fileUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {canPreview ? "View latest artwork" : "Download latest artwork"}
                  </a>
                );
              })()}
            </article>
            {previousVersions.length > 0 && (
              <section className="production-artwork-previous-versions">
                <h3>Previous versions</h3>
                <ol className="production-artwork-version-list">
                  {previousVersions.map((attachment) => {
                    const fileUrl = `/api/production/artwork/${encodeURIComponent(attachment.id)}`;
                    const canPreview = ["application/pdf", "image/jpeg", "image/png", "image/svg+xml"]
                      .includes(attachment.contentType);
                    return (
                      <li key={attachment.id}>
                        <span>
                          <strong>Artwork name: {attachment.originalName}</strong>
                          <small>Version: {formatProductionArtworkVersion(attachment.version, artworkVersionFormat)}</small>
                          <small>Date: {new Date(attachment.createdAt).toLocaleString()}</small>
                          <small className="production-artwork-revision-comment">
                            Revision comments: {attachment.revisionComment || "—"}
                          </small>
                        </span>
                        <a
                          href={canPreview ? `${fileUrl}?preview=1` : fileUrl}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {canPreview ? "View" : "Download"}
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
          </>
        ) : currentHistory ? (
          <p className="production-chart-empty">No artwork versions have been uploaded for this job.</p>
        ) : (
          <p className="production-chart-empty">Loading artwork history…</p>
        )}
      </div>
    </dialog>
  );
}

function CreateProductionItemForm({
  workspaceId,
  cartonTypes,
  item,
  title = "Create an item",
  onCreated,
  onCustomerCreated,
  onCancel,
}: {
  workspaceId: string;
  cartonTypes: string[];
  item?: ProductionDashboardItem;
  title?: string;
  onCreated: (item: ProductionDashboardItem) => void;
  onCustomerCreated?: (customer: ProductionDashboardCustomer) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [boxType, setBoxType] = useState(item?.boxType ?? "");
  const [closureType, setClosureType] = useState(item?.closureType ?? "");
  const [customers, setCustomers] = useState<ProductionDashboardCustomer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState(item?.customerId ?? "");
  const [topLiner, setTopLiner] = useState(item?.topLiner ?? "");
  const [medium, setMedium] = useState(item?.medium ?? "");
  const [bottomLiner, setBottomLiner] = useState(item?.bottomLiner ?? "");
  const [length, setLength] = useState(item?.length ?? "");
  const [width, setWidth] = useState(item?.width ?? "");
  const [height, setHeight] = useState(item?.height ?? "");
  const [unit, setUnit] = useState<"mm" | "in">(item?.unit ?? "mm");
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(Boolean(workspaceId));
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState(
    workspaceId ? "" : "No production workspace is available for this product.",
  );
  const [hasError, setHasError] = useState(!workspaceId);

  useEffect(() => {
    let active = true;
    if (!workspaceId) {
      return () => {
        active = false;
      };
    }

    requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/customers`,
      { method: "GET" },
    )
      .then((result) => {
        if (!Array.isArray(result.customers) || !result.customers.every(isProductionDashboardCustomer)) {
          throw new Error("The server returned invalid customer details.");
        }
        if (active) setCustomers(result.customers);
      })
      .catch((error) => {
        if (!active) return;
        console.error("Could not load customers for the product:", error);
        setStatus(`Could not load customers: ${error instanceof Error ? error.message : String(error)}`);
        setHasError(true);
      })
      .finally(() => {
        if (active) setIsLoadingCustomers(false);
      });

    return () => {
      active = false;
    };
  }, [workspaceId]);

  const submitItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspaceId) {
      setStatus("No production workspace is available for this product.");
      setHasError(true);
      return;
    }
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        item
          ? `/api/production/workspaces/${encodeURIComponent(workspaceId)}/items/${encodeURIComponent(item.id)}`
          : `/api/production/workspaces/${encodeURIComponent(workspaceId)}/items`,
        {
          method: item ? "PATCH" : "POST",
          body: JSON.stringify({
            customerId: selectedCustomerId,
            name,
            boxType,
            closureType,
            topLiner,
            medium,
            bottomLiner,
            length,
            width,
            height,
            unit,
          }),
        },
      );
      if (!isProductionDashboardItem(result.item)) {
        throw new Error("The server returned invalid item details.");
      }
      onCreated(result.item);
    } catch (error) {
      console.error("Could not create the production item:", error);
      setStatus(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  if (isCreatingCustomer) {
    return (
      <CreateProductionCustomerForm
        onCancel={() => setIsCreatingCustomer(false)}
        onCreated={(customer) => {
          setCustomers((current) =>
            [...current, customer].sort((left, right) => left.name.localeCompare(right.name)),
          );
          setSelectedCustomerId(customer.id);
          onCustomerCreated?.(customer);
          setIsCreatingCustomer(false);
          notifyToast(`Customer ${customer.name} added and selected.`);
          setHasError(false);
        }}
        workspaceId={workspaceId}
      />
    );
  }

  return (
    <form className="production-item-create-form" onSubmit={submitItem}>
      <h3>{title}</h3>
      <div className="production-order-item-picker">
        <label className="production-order-booking-field" htmlFor="production-item-customer">
          Customer
          <select
            disabled={isLoadingCustomers}
            id="production-item-customer"
            onChange={(event) => setSelectedCustomerId(event.currentTarget.value)}
            required
            value={selectedCustomerId}
          >
            <option value="">
              {isLoadingCustomers
                ? "Loading customers…"
                : customers.length
                  ? "Select a customer"
                  : "No customers yet"}
            </option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}{customer.contactPerson ? ` — ${customer.contactPerson}` : ""}
              </option>
            ))}
          </select>
        </label>
        <button
          className="production-text-action"
          disabled={!workspaceId || isLoadingCustomers || isSaving}
          onClick={() => {
            setStatus("");
            setIsCreatingCustomer(true);
          }}
          type="button"
        >
          <FiPlus aria-hidden="true" /> Add customer
        </button>
      </div>
      <label className="production-order-booking-field">
        Item name
        <input
          maxLength={100}
          onChange={(event) => setName(event.currentTarget.value)}
          required
          value={name}
        />
      </label>
      <label className="production-order-booking-field">
        Carton type
        <select
          onChange={(event) => setBoxType(event.currentTarget.value)}
          required
          value={boxType}
        >
          <option value="">Select a carton type</option>
          {cartonTypes.map((cartonType) => (
            <option key={cartonType} value={cartonType}>{cartonType}</option>
          ))}
        </select>
      </label>
      <label className="production-order-booking-field">
        Closure type
        <select
          onChange={(event) => setClosureType(event.currentTarget.value)}
          required
          value={closureType}
        >
          <option value="">Select a closure type</option>
          {PRODUCTION_ITEM_CLOSURE_TYPES.map((type) => (
            <option key={type} value={type}>{type}</option>
          ))}
        </select>
      </label>
      <div className="production-item-paper-row">
        <label className="production-order-booking-field">
          Top liner
          <input
            maxLength={60}
            onChange={(event) => setTopLiner(event.currentTarget.value)}
            placeholder="150k"
            required
            value={topLiner}
          />
        </label>
        <label className="production-order-booking-field">
          Medium
          <input
            maxLength={60}
            onChange={(event) => setMedium(event.currentTarget.value)}
            placeholder="150b"
            required
            value={medium}
          />
        </label>
        <label className="production-order-booking-field">
          Bottom liner
          <input
            maxLength={60}
            onChange={(event) => setBottomLiner(event.currentTarget.value)}
            placeholder="150c"
            required
            value={bottomLiner}
          />
        </label>
      </div>
      <div className="production-item-size-row">
        <label className="production-order-booking-field">
          Length
          <input
            min="0.001"
            onChange={(event) => setLength(event.currentTarget.value)}
            required
            step="any"
            type="number"
            value={length}
          />
        </label>
        <label className="production-order-booking-field">
          Width
          <input
            min="0.001"
            onChange={(event) => setWidth(event.currentTarget.value)}
            required
            step="any"
            type="number"
            value={width}
          />
        </label>
        <label className="production-order-booking-field">
          Height
          <input
            min="0.001"
            onChange={(event) => setHeight(event.currentTarget.value)}
            required
            step="any"
            type="number"
            value={height}
          />
        </label>
        <label className="production-order-booking-field">
          Unit
          <select
            onChange={(event) => {
              const nextUnit = event.currentTarget.value;
              if (nextUnit === "mm" || nextUnit === "in") setUnit(nextUnit);
            }}
            value={unit}
          >
            <option value="mm">mm</option>
            <option value="in">in</option>
          </select>
        </label>
      </div>
      {status && (
        <p
          className={hasError ? "production-order-booking-error" : "production-order-booking-status"}
          role={hasError ? "alert" : "status"}
        >
          {status}
        </p>
      )}
      <div className="production-order-booking-actions">
        <button
          className="production-primary-button"
          disabled={!workspaceId || isSaving || isLoadingCustomers}
          type="submit"
        >
          {isSaving ? "Saving…" : item ? "Save changes" : "Save item"}
        </button>
        <button className="production-text-action" disabled={isSaving} onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </form>
  );
}

function CreateProductionItemDialog({
  open,
  workspaces,
  cartonTypes,
  defaultWorkspaceId,
  onClose,
  onCreated,
}: {
  open: boolean;
  workspaces: ProductionDashboardWorkspace[];
  cartonTypes: string[];
  defaultWorkspaceId: string;
  onClose: () => void;
  onCreated: (item: ProductionDashboardItem) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [workspaceId, setWorkspaceId] = useState(defaultWorkspaceId);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setWorkspaceId(defaultWorkspaceId);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [defaultWorkspaceId, open]);

  return (
    <dialog
      aria-labelledby="production-create-product-title"
      className="production-order-booking-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
      ref={dialogRef}
    >
      <div className="production-order-booking-content">
        <div className="production-order-booking-heading">
          <span className="production-panel-kicker">PRODUCT CATALOG</span>
          <h2 id="production-create-product-title">Create a product</h2>
          <p>Add a product to the selected workspace catalog.</p>
        </div>
        {workspaces.length > 1 && (
          <label className="production-order-booking-field">
            Workspace
            <select
              onChange={(event) => setWorkspaceId(event.currentTarget.value)}
              required
              value={workspaceId}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <CreateProductionItemForm
          cartonTypes={cartonTypes}
          key={workspaceId}
          onCancel={onClose}
          onCreated={onCreated}
          workspaceId={workspaceId}
          title="Product details"
        />
      </div>
    </dialog>
  );
}

function CreateProductionCustomerForm({
  workspaceId,
  customer,
  onCreated,
  onCancel,
}: {
  workspaceId: string;
  customer?: ProductionDashboardCustomer;
  onCreated: (customer: ProductionDashboardCustomer) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(customer?.name ?? "");
  const [kraPin, setKraPin] = useState(customer?.kraPin ?? "");
  const [vatExempt, setVatExempt] = useState(customer?.vatExempt ?? false);
  const [contactPerson, setContactPerson] = useState(customer?.contactPerson ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");

  const submitCustomer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    try {
      const result = await requestProductionJson(
        customer
          ? `/api/production/workspaces/${encodeURIComponent(workspaceId)}/customers/${encodeURIComponent(customer.id)}`
          : `/api/production/workspaces/${encodeURIComponent(workspaceId)}/customers`,
        {
          method: customer ? "PATCH" : "POST",
          body: JSON.stringify({ name, kraPin, vatExempt, contactPerson, phone, email, address }),
        },
      );
      if (!isProductionDashboardCustomer(result.customer)) {
        throw new Error("The server returned invalid customer details.");
      }
      onCreated(result.customer);
    } catch (error) {
      console.error(
        customer ? "Could not update the production customer:" : "Could not create the production customer:",
        error,
      );
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form className="production-item-create-form" onSubmit={submitCustomer}>
      <h3>{customer ? "Update customer" : "Add a customer"}</h3>
      <label className="production-order-booking-field">
        Customer name
        <input
          disabled={Boolean(customer)}
          maxLength={120}
          onChange={(event) => setName(event.currentTarget.value)}
          required
          value={name}
        />
      </label>
      <label className="production-order-booking-field">
        KRA PIN{customer ? " (optional)" : ""}
        <input
          autoCapitalize="characters"
          disabled={Boolean(customer)}
          maxLength={20}
          onChange={(event) => setKraPin(event.currentTarget.value)}
          required={!customer}
          value={kraPin}
        />
      </label>
      <label className="production-order-booking-field">
        VAT treatment
        <select
          onChange={(event) => setVatExempt(event.currentTarget.value === "exempt")}
          value={vatExempt ? "exempt" : "taxable"}
        >
          <option value="taxable">Taxable (default)</option>
          <option value="exempt">VAT exempt</option>
        </select>
      </label>
      <label className="production-order-booking-field">
        Contact person{customer ? " (optional)" : ""}
        <input
          maxLength={120}
          onChange={(event) => setContactPerson(event.currentTarget.value)}
          required={!customer}
          value={contactPerson}
        />
      </label>
      <div className="production-customer-details-row">
        <label className="production-order-booking-field">
          Phone{customer ? " (optional)" : ""}
          <input
            maxLength={40}
            onChange={(event) => setPhone(event.currentTarget.value)}
            required={!customer}
            type="tel"
            value={phone}
          />
        </label>
        <label className="production-order-booking-field">
          Email{customer ? " (optional)" : ""}
          <input
            maxLength={254}
            onChange={(event) => setEmail(event.currentTarget.value)}
            required={!customer}
            type="email"
            value={email}
          />
        </label>
      </div>
      <label className="production-order-booking-field">
        Address{customer ? " (optional)" : ""}
        <input
          maxLength={300}
          onChange={(event) => setAddress(event.currentTarget.value)}
          required={!customer}
          value={address}
        />
      </label>
      {status && <p className="production-order-booking-error" role="alert">{status}</p>}
      <div className="production-order-booking-actions">
        <button className="production-primary-button" disabled={isSaving} type="submit">
          {isSaving ? "Saving…" : customer ? "Save changes" : "Save customer"}
        </button>
        <button className="production-text-action" disabled={isSaving} onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </form>
  );
}

function CreateProductionCustomerDialog({
  open,
  workspaces,
  defaultWorkspaceId,
  customer,
  onClose,
  onCreated,
}: {
  open: boolean;
  workspaces: ProductionDashboardWorkspace[];
  defaultWorkspaceId: string;
  customer?: ProductionDashboardCustomer;
  onClose: () => void;
  onCreated: (customer: ProductionDashboardCustomer) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [workspaceId, setWorkspaceId] = useState(defaultWorkspaceId);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setWorkspaceId(defaultWorkspaceId);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [defaultWorkspaceId, open]);

  return (
    <dialog
      aria-labelledby="production-create-customer-title"
      className="production-order-booking-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
      ref={dialogRef}
    >
      <div className="production-order-booking-content">
        <div className="production-order-booking-heading">
          <span className="production-panel-kicker">CUSTOMER CATALOG</span>
          <h2 id="production-create-customer-title">{customer ? "Update customer" : "Create a customer"}</h2>
          <p>Customer details are shared across workspaces.</p>
        </div>
        {!customer && workspaces.length > 1 && (
          <label className="production-order-booking-field">
            Workspace
            <select
              onChange={(event) => setWorkspaceId(event.currentTarget.value)}
              required
              value={workspaceId}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <CreateProductionCustomerForm
          customer={customer}
          key={`${workspaceId}-${customer?.id ?? "new"}`}
          onCancel={onClose}
          onCreated={onCreated}
          workspaceId={workspaceId}
        />
      </div>
    </dialog>
  );
}

function OrderBookingDialog({
  open,
  workspaces,
  cartonTypes,
  defaultWorkspaceId,
  onClose,
  onBooked,
}: {
  open: boolean;
  workspaces: ProductionDashboardWorkspace[];
  cartonTypes: string[];
  defaultWorkspaceId: string;
  onClose: () => void;
  onBooked: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const itemSelectRef = useRef<HTMLSelectElement>(null);
  const [workspaceId, setWorkspaceId] = useState(defaultWorkspaceId);
  const [items, setItems] = useState<ProductionDashboardItem[]>([]);
  const [customers, setCustomers] = useState<ProductionDashboardCustomer[]>([]);
  const [orderLines, setOrderLines] = useState<ProductionOrderLineDraft[]>([
    { id: "order-line-1", itemId: "", orderQty: "" },
  ]);
  const orderLineSequence = useRef(1);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [customerPO, setCustomerPO] = useState("");
  const [orderDate, setOrderDate] = useState(() => dateKey(new Date()));
  const [deliveryDate, setDeliveryDate] = useState("");
  const [isLoadingItems, setIsLoadingItems] = useState(false);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [isCreatingItem, setIsCreatingItem] = useState(false);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setWorkspaceId(defaultWorkspaceId);
      setItems([]);
      setCustomers([]);
      setOrderLines([{ id: "order-line-1", itemId: "", orderQty: "" }]);
      orderLineSequence.current = 1;
      setSelectedCustomerId("");
      setCustomerPO("");
      setOrderDate(dateKey(new Date()));
      setDeliveryDate("");
      setIsCreatingItem(false);
      setIsCreatingCustomer(false);
      setIsLoadingItems(true);
      setIsLoadingCustomers(true);
      setStatus("");
      setHasError(false);
      dialog.showModal();
      itemSelectRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [defaultWorkspaceId, open]);

  useEffect(() => {
    if (!open || !workspaceId) return;

    let active = true;
    requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/items`,
      { method: "GET" },
    )
      .then((result) => {
        if (!Array.isArray(result.items) || !result.items.every(isProductionDashboardItem)) {
          throw new Error("The server returned invalid item details.");
        }
        if (active) setItems(result.items);
      })
      .catch((error) => {
        if (!active) return;
        console.error("Could not load production items:", error);
        setStatus(`Could not load items: ${error instanceof Error ? error.message : String(error)}`);
        setHasError(true);
      })
      .finally(() => {
        if (active) setIsLoadingItems(false);
      });

    return () => {
      active = false;
    };
  }, [open, workspaceId]);

  useEffect(() => {
    if (!open || !workspaceId) return;

    let active = true;
    requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/customers`,
      { method: "GET" },
    )
      .then((result) => {
        if (!Array.isArray(result.customers) || !result.customers.every(isProductionDashboardCustomer)) {
          throw new Error("The server returned invalid customer details.");
        }
        if (active) setCustomers(result.customers);
      })
      .catch((error) => {
        if (!active) return;
        console.error("Could not load production customers:", error);
        setStatus(`Could not load customers: ${error instanceof Error ? error.message : String(error)}`);
        setHasError(true);
      })
      .finally(() => {
        if (active) setIsLoadingCustomers(false);
      });

    return () => {
      active = false;
    };
  }, [open, workspaceId]);

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) ?? null;
  const createOrderLineId = () => {
    orderLineSequence.current += 1;
    return `order-line-${orderLineSequence.current}`;
  };
  const updateOrderLine = (
    lineId: string,
    field: "itemId" | "orderQty",
    value: string,
  ) => {
    setOrderLines((current) => current.map((line) =>
      line.id === lineId ? { ...line, [field]: value } : line,
    ));
  };
  const removeOrderLine = (lineId: string) => {
    const replacementLine = {
      id: createOrderLineId(),
      itemId: "",
      orderQty: "",
    };
    setOrderLines((current) => {
      const remaining = current.filter((line) => line.id !== lineId);
      return remaining.length
        ? remaining
        : [replacementLine];
    });
  };

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/order-bookings`,
        {
          method: "POST",
          body: JSON.stringify({
            customerId: selectedCustomerId,
            customerPO,
            orderDate,
            deliveryDate,
            lines: orderLines.map(({ itemId, orderQty: lineOrderQty }) => ({
              itemId,
              orderQty: lineOrderQty,
            })),
          }),
        },
      );
      const bookedJobs = Array.isArray(result.jobs)
        ? result.jobs.filter(isRecord)
        : isRecord(result.job)
          ? [result.job]
          : [];
      const jobNumbers = bookedJobs
        .map((job) => isRecord(job.data) && typeof job.data.jobNo === "string" ? job.data.jobNo : "")
        .filter(Boolean);
      setStatus(
        jobNumbers.length
          ? `${jobNumbers.length} order line${jobNumbers.length === 1 ? "" : "s"} booked: ${jobNumbers.join(", ")}.`
          : `${orderLines.length} order line${orderLines.length === 1 ? "" : "s"} booked.`,
      );
      setOrderLines([{ id: createOrderLineId(), itemId: "", orderQty: "" }]);
      setSelectedCustomerId("");
      setCustomerPO("");
      setDeliveryDate("");
      onBooked();
    } catch (error) {
      console.error("Could not book the production order:", error);
      setStatus(`Could not book order: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <dialog
      aria-labelledby="production-order-booking-title"
      className="production-order-booking-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
      ref={dialogRef}
    >
      <div className="production-order-booking-content">
        <div className="production-order-booking-heading">
          <span className="production-panel-kicker">ORDER BOOKING</span>
          <h2 id="production-order-booking-title">Book a customer order</h2>
          <p>A job sheet number will be generated automatically.</p>
        </div>
        {workspaces.length > 1 && (
          <label className="production-order-booking-field">
            Workspace
            <select
              onChange={(event) => {
                setWorkspaceId(event.currentTarget.value);
                setItems([]);
                setCustomers([]);
                setOrderLines([{ id: createOrderLineId(), itemId: "", orderQty: "" }]);
                setSelectedCustomerId("");
                setIsLoadingItems(true);
                setIsLoadingCustomers(true);
                setStatus("");
                setHasError(false);
              }}
              required
              value={workspaceId}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {isCreatingItem ? (
          <CreateProductionItemForm
            cartonTypes={cartonTypes}
            key={workspaceId}
            onCustomerCreated={(customer) => {
              setCustomers((current) =>
                [...current, customer].sort((left, right) => left.name.localeCompare(right.name)),
              );
              setSelectedCustomerId(customer.id);
            }}
            onCancel={() => setIsCreatingItem(false)}
            onCreated={(item) => {
              setItems((current) =>
                [...current, item].sort((left, right) => left.itemCode.localeCompare(right.itemCode)),
              );
              const newLineId = createOrderLineId();
              setOrderLines((current) => {
                const emptyLine = current.find((line) => !line.itemId);
                return emptyLine
                  ? current.map((line) => line.id === emptyLine.id ? { ...line, itemId: item.id } : line)
                  : [...current, { id: newLineId, itemId: item.id, orderQty: "" }];
              });
              if (!selectedCustomerId && item.customerId) setSelectedCustomerId(item.customerId);
              setIsCreatingItem(false);
              notifyToast(`Item ${item.itemCode} saved and selected.`);
              setHasError(false);
            }}
            workspaceId={workspaceId}
          />
        ) : isCreatingCustomer ? (
          <CreateProductionCustomerForm
            onCancel={() => setIsCreatingCustomer(false)}
            onCreated={(customer) => {
              setCustomers((current) =>
                [...current, customer].sort((left, right) => left.name.localeCompare(right.name)),
              );
              setSelectedCustomerId(customer.id);
              setIsCreatingCustomer(false);
              notifyToast(`Customer ${customer.name} added and selected.`);
              setHasError(false);
            }}
            workspaceId={workspaceId}
          />
        ) : (
          <form className="production-order-booking-form" onSubmit={submitOrder}>
          <div className="production-order-lines">
            {orderLines.map((line, index) => {
              const item = items.find((entry) => entry.id === line.itemId);
              return (
                <section className="production-order-line" key={line.id}>
                  <div className="production-order-line-heading">
                    <strong>Order line {index + 1}</strong>
                    {orderLines.length > 1 && (
                      <button
                        aria-label={`Remove order line ${index + 1}`}
                        className="production-text-action"
                        onClick={() => removeOrderLine(line.id)}
                        type="button"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="production-order-booking-row">
                    <label className="production-order-booking-field">
                      Product
                      <select
                        onChange={(event) => {
                          const itemId = event.currentTarget.value;
                          const selectedProduct = items.find((entry) => entry.id === itemId);
                          updateOrderLine(line.id, "itemId", itemId);
                          if (!selectedCustomerId && selectedProduct?.customerId) {
                            setSelectedCustomerId(selectedProduct.customerId);
                          }
                        }}
                        ref={index === 0 ? itemSelectRef : undefined}
                        required
                        value={line.itemId}
                      >
                        <option value="">
                          {isLoadingItems
                            ? "Loading items…"
                            : items.length
                              ? "Select a product"
                              : "No products yet"}
                        </option>
                        {items.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.itemCode} — {entry.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="production-order-booking-field">
                      Quantity
                      <input
                        inputMode="numeric"
                        min="1"
                        onChange={(event) => updateOrderLine(line.id, "orderQty", event.currentTarget.value)}
                        required
                        step="1"
                        type="number"
                        value={line.orderQty}
                      />
                    </label>
                  </div>
                  {item && (
                    <div className="production-order-item-summary">
                      <strong>{item.itemCode} · {item.name}</strong>
                      <span>{item.boxType}</span>
                      <span>{item.closureType || "Closure type not set"}</span>
                      <span>{item.topLiner}/{item.medium}/{item.bottomLiner}</span>
                      <span>{item.length} × {item.width} × {item.height} {item.unit}</span>
                    </div>
                  )}
                </section>
              );
            })}
            <div className="production-order-line-actions">
              <button
                className="production-text-action"
                disabled={isLoadingItems}
                onClick={() => {
                  const lineId = createOrderLineId();
                  setOrderLines((current) => [
                    ...current,
                    { id: lineId, itemId: "", orderQty: "" },
                  ]);
                }}
                type="button"
              >
                <FiPlus aria-hidden="true" /> Add order line
              </button>
              <button
                className="production-text-action"
                disabled={isLoadingItems || !workspaceId}
                onClick={() => {
                  setStatus("");
                  setHasError(false);
                  setIsCreatingItem(true);
                }}
                type="button"
              >
                <FiPlus aria-hidden="true" /> Create product
              </button>
            </div>
          </div>
          <div className="production-order-item-picker">
            <label className="production-order-booking-field" htmlFor="production-order-customer">
              Customer
              <select
                id="production-order-customer"
                disabled={isLoadingCustomers}
                onChange={(event) => setSelectedCustomerId(event.currentTarget.value)}
                required
                value={selectedCustomerId}
              >
                <option value="">
                  {isLoadingCustomers
                    ? "Loading customers…"
                    : customers.length
                      ? "Select a customer"
                      : "No customers yet"}
                </option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}{customer.contactPerson ? ` — ${customer.contactPerson}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="production-text-action"
              disabled={isLoadingCustomers || !workspaceId}
              onClick={() => {
                setStatus("");
                setHasError(false);
                setIsCreatingCustomer(true);
              }}
              type="button"
            >
              <FiPlus aria-hidden="true" /> Add customer
            </button>
          </div>
          {selectedCustomer && (
            <div className="production-order-item-summary">
              <strong>{selectedCustomer.name}</strong>
              {selectedCustomer.kraPin && <span>KRA PIN: {selectedCustomer.kraPin}</span>}
              {selectedCustomer.contactPerson && <span>Contact: {selectedCustomer.contactPerson}</span>}
              {selectedCustomer.phone && <span>Phone: {selectedCustomer.phone}</span>}
              {selectedCustomer.email && <span>Email: {selectedCustomer.email}</span>}
              {selectedCustomer.address && <span>Address: {selectedCustomer.address}</span>}
            </div>
          )}
          <label className="production-order-booking-field">
            Customer PO number (optional)
            <input
              maxLength={60}
              onChange={(event) => setCustomerPO(event.currentTarget.value)}
              value={customerPO}
            />
          </label>
          <div className="production-order-booking-row">
            <label className="production-order-booking-field">
              Order date
              <input
                onChange={(event) => setOrderDate(event.currentTarget.value)}
                required
                type="date"
                value={orderDate}
              />
            </label>
            <label className="production-order-booking-field">
              Delivery date
              <input
                onChange={(event) => setDeliveryDate(event.currentTarget.value)}
                required
                type="date"
                value={deliveryDate}
              />
            </label>
          </div>
          {status && (
            <p aria-live="polite" className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>
              {status}
            </p>
          )}
          <div className="production-order-booking-actions">
            <button
              className="production-primary-button"
              disabled={isSaving || isLoadingItems || isLoadingCustomers}
              type="submit"
            >
              {isSaving ? "Booking…" : `Book ${orderLines.length} order line${orderLines.length === 1 ? "" : "s"}`}
            </button>
            <button
              className="production-text-action"
              disabled={isSaving}
              onClick={onClose}
              type="button"
            >
              Close
            </button>
          </div>
          </form>
        )}
      </div>
    </dialog>
  );
}

function ArtworkUploadButton({
  job,
  onUploaded,
  onRegisterUploadTrigger,
}: {
  job: ProductionDashboardJob;
  onUploaded?: () => void;
  onRegisterUploadTrigger?: (
    jobId: string,
    trigger: (() => void) | null,
  ) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadDialogRef = useRef<HTMLDialogElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [revisionComment, setRevisionComment] = useState("");

  useEffect(() => {
    const dialog = uploadDialogRef.current;
    if (!dialog) return;
    if (pendingUploadFile && !dialog.open) dialog.showModal();
    if (!pendingUploadFile && dialog.open) dialog.close();
  }, [pendingUploadFile]);

  useEffect(() => {
    if (!onRegisterUploadTrigger) return;
    const trigger = () => fileInputRef.current?.click();
    onRegisterUploadTrigger(job.id, trigger);
    return () => onRegisterUploadTrigger(job.id, null);
  }, [job.id, onRegisterUploadTrigger]);

  const selectArtwork = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    event.currentTarget.value = "";
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setStatus("Only PDF files can be uploaded as artwork.");
      setHasError(true);
      return;
    }
    if (file.size > MAX_ARTWORK_FILE_BYTES) {
      setStatus("Artwork files must be 5 MB or smaller.");
      setHasError(true);
      return;
    }
    setStatus("");
    setHasError(false);
    setRevisionComment("");
    setPendingUploadFile(file);
  };

  const uploadArtwork = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const file = pendingUploadFile;
    if (!file) return;
    setIsUploading(true);
    setStatus("Uploading artwork…");
    setHasError(false);
    try {
      const jobPath = `/api/production/jobs/${encodeURIComponent(job.id)}/artwork`;
      const upload = await requestProductionJson(`${jobPath}/upload-url`, {
        method: "POST",
        body: JSON.stringify({ fileName: file.name, fileSize: file.size }),
      });
      if (
        typeof upload.pathname !== "string" ||
        typeof upload.presignedUrl !== "string" ||
        typeof upload.contentType !== "string"
      ) {
        throw new Error("The server returned an invalid artwork upload URL.");
      }

      const response = await fetch(upload.presignedUrl, {
        method: "PUT",
        headers: { "Content-Type": upload.contentType },
        body: file,
      });
      if (!response.ok) {
        throw new Error(`Artwork upload failed (${response.status}).`);
      }

      await requestProductionJson(jobPath, {
        method: "POST",
        body: JSON.stringify({
          pathname: upload.pathname,
          fileName: file.name,
          revisionComment,
        }),
      });
      notifyToast(job.itemId
        ? "New artwork version uploaded."
        : "Artwork attached.");
      setStatus("");
      setPendingUploadFile(null);
      setRevisionComment("");
      onUploaded?.();
    } catch (error) {
      console.error("Could not attach artwork to the production job:", error);
      setStatus(`Could not attach artwork: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsUploading(false);
    }
  };

  const deleteArtwork = async () => {
    if (!window.confirm(`Delete the artwork attached to ${job.jobNo || "this job"}?`)) return;

    setIsDeleting(true);
    setStatus("Deleting artwork…");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/jobs/${encodeURIComponent(job.id)}/artwork`,
        { method: "DELETE" },
      );
      notifyToast("Artwork deleted.");
      onUploaded?.();
    } catch (error) {
      console.error("Could not delete artwork from the production job:", error);
      setStatus(`Could not delete artwork: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsDeleting(false);
    }
  };

  if (job.artworkCount > 0 && !job.productArtwork && !job.itemId) {
    return (
      <div className="production-artwork-upload">
        <span className="production-artwork-attached">
          <FiCheckCircle aria-hidden="true" />
          {job.productArtwork ? "Product artwork saved" : "Artwork attached"}
        </span>
        <button
          aria-label={`Delete artwork for ${job.jobNo || "job"}`}
          className="production-table-action production-artwork-delete-button"
          disabled={isDeleting}
          onClick={() => void deleteArtwork()}
          type="button"
        >
          <FiTrash2 aria-hidden="true" />
          {isDeleting ? "Deleting…" : "Delete artwork"}
        </button>
        {status && <small aria-live="polite" role={hasError ? "alert" : "status"}>{status}</small>}
      </div>
    );
  }

  return (
    <div className="production-artwork-upload">
      {job.productArtwork && (
        <span className="production-artwork-attached">
          <FiCheckCircle aria-hidden="true" />
          {job.artworkCount} artwork version{job.artworkCount === 1 ? "" : "s"}
        </span>
      )}
      <input
        ref={fileInputRef}
        accept=".pdf,application/pdf"
        aria-label={`${job.productArtwork ? "New artwork version" : "Artwork file"} for ${job.jobNo || "untitled job"}`}
        className="sr-only"
        disabled={isUploading}
        onChange={selectArtwork}
        type="file"
      />
      <button
        aria-label={isUploading
          ? `Uploading artwork for ${job.jobNo || "job"}`
          : job.productArtwork
            ? `Upload new artwork version for ${job.jobNo || "product"}`
            : `Attach artwork to ${job.jobNo || "job"}`}
        className="production-table-action production-artwork-attach-button"
        disabled={isUploading}
        onClick={() => fileInputRef.current?.click()}
        title={isUploading
          ? "Uploading artwork"
          : job.productArtwork
            ? "Upload new artwork version"
            : "Attach artwork"}
        type="button"
      >
        {isUploading
          ? <FiLoader className="production-refresh-spinner" aria-hidden="true" />
          : <FiPaperclip aria-hidden="true" />}
      </button>
      <dialog
        aria-labelledby={`artwork-upload-title-${job.id}`}
        className="production-artwork-upload-dialog"
        onCancel={(event) => {
          event.preventDefault();
          if (!isUploading) setPendingUploadFile(null);
        }}
        ref={uploadDialogRef}
      >
        <form onSubmit={uploadArtwork}>
          <div className="production-artwork-history-heading">
            <div>
              <span className="production-panel-kicker">NEW ARTWORK VERSION</span>
              <h2 id={`artwork-upload-title-${job.id}`}>Upload artwork</h2>
              <p>{pendingUploadFile?.name}</p>
            </div>
          </div>
          <label className="production-order-booking-field">
            Revision comments (optional)
            <textarea
              maxLength={MAX_ARTWORK_REVISION_COMMENT_LENGTH}
              onChange={(event) => setRevisionComment(event.currentTarget.value)}
              placeholder="Describe what changed in this version"
              rows={4}
              value={revisionComment}
            />
          </label>
          {status && (
            <small aria-live="polite" role={hasError ? "alert" : "status"}>
              {status}
            </small>
          )}
          <div className="production-artwork-upload-actions">
            <button
              className="production-primary-button"
              disabled={isUploading}
              type="submit"
            >
              {isUploading ? "Uploading…" : "Upload version"}
            </button>
            <button
              className="production-text-action"
              disabled={isUploading}
              onClick={() => {
                setStatus("");
                setPendingUploadFile(null);
              }}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
      {!pendingUploadFile && status && (
        <small aria-live="polite" role={hasError ? "alert" : "status"}>{status}</small>
      )}
    </div>
  );
}

function PrintingArtworkViewer({
  attachment,
  fitViewport = false,
}: {
  attachment: ProductionDashboardAttachment;
  fitViewport?: boolean;
}) {
  const [zoom, setZoom] = useState(100);
  const fileUrl = `/api/production/artwork/${encodeURIComponent(attachment.id)}`;
  const isPdf = attachment.contentType === "application/pdf";
  const previewUrl = `${fileUrl}?preview=1`;

  return (
    <article className="production-printing-artwork-file">
      {isPdf ? (
        <>
          <div className="production-printing-artwork-toolbar">
            <strong>{attachment.originalName}</strong>
            <div
              aria-label={`PDF controls for ${attachment.originalName}`}
              className="production-printing-artwork-controls"
              role="group"
            >
              <button
                aria-label="Zoom out"
                disabled={zoom <= 50}
                onClick={() => setZoom((current) => Math.max(50, current - 25))}
                type="button"
              >
                −
              </button>
              <output aria-live="polite">{zoom}%</output>
              <button
                aria-label="Zoom in"
                disabled={zoom >= 200}
                onClick={() => setZoom((current) => Math.min(200, current + 25))}
                type="button"
              >
                +
              </button>
              <button onClick={() => setZoom(100)} type="button">Reset zoom</button>
              <a download={attachment.originalName} href={fileUrl}>Download</a>
            </div>
          </div>
          <ProductionArtworkPdfPreview
            downloadUrl={fileUrl}
            fitViewport={fitViewport}
            src={previewUrl}
            zoom={zoom}
          />
        </>
      ) : (
        <div className="production-printing-artwork-toolbar">
          <div>
            <strong>{attachment.originalName}</strong>
            <p>Inline preview is available for PDF artwork.</p>
          </div>
          <a download={attachment.originalName} href={fileUrl}>Download artwork</a>
        </div>
      )}
    </article>
  );
}

type QuoteFormState = {
  customerId: string;
  currency: "KES" | "USD" | "EUR";
  validUntil: string;
  inquiryReference: string;
  notes: string;
  lines: ProductionQuoteLineInput[];
};

function emptyQuoteLine(): ProductionQuoteLineInput {
  return {
    itemId: "",
    quantity: "1000",
    boardAreaM2: "",
    boardGsm: "",
    paperCostPerKg: "",
    trimWastePercent: "0",
    conversionCost: "",
    consumablesCost: "0",
    marginPercent: "",
  };
}

function dateAfterDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

function formatQuoteAmount(amount: string | number, currency: string): string {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

function printProductionQuote(quote: ProductionDashboardQuote) {
  const printWindow = window.open("", "_blank", "width=1000,height=800");
  if (!printWindow) {
    notifyToast("Allow pop-ups to print or download this quote.", "error");
    return;
  }
  const escapeHtml = (value: string) => value.replace(/[&<>\"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] ?? character);
  const lines = quote.lines.map((line) => `
    <tr>
      <td><strong>${escapeHtml(line.itemCode)}</strong><br>${escapeHtml(line.itemName)}</td>
      <td>${escapeHtml(quoteLineSpec(line))}</td>
      <td class="number">${line.quantity.toLocaleString("en-KE")}</td>
      <td class="number">${escapeHtml(formatQuoteAmount(line.unitPrice, quote.currency))}</td>
      <td class="number">${escapeHtml(formatQuoteAmount(line.linePriceTotal, quote.currency))}</td>
    </tr>`).join("");
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(quote.quoteNo)} quote</title>
    <style>
      body{font:14px Arial,sans-serif;color:#18212b;margin:40px}h1{font-size:26px;margin:0 0 4px}h2{font-size:16px;margin:0 0 18px;color:#596575}
      .top{display:flex;justify-content:space-between;border-bottom:2px solid #b98b2f;padding-bottom:18px;margin-bottom:22px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:9px 24px;margin:20px 0 26px}.meta span{color:#647080}
      table{width:100%;border-collapse:collapse}th,td{padding:10px 8px;border-bottom:1px solid #dbe0e6;text-align:left;vertical-align:top}th{background:#f3f5f7;font-size:12px;text-transform:uppercase}.number{text-align:right;white-space:nowrap}
      .total{margin:20px 0 0 auto;width:260px;display:flex;justify-content:space-between;font-size:18px;font-weight:bold;border-top:2px solid #18212b;padding-top:12px}.notes{margin-top:24px;white-space:pre-wrap}.footer{margin-top:44px;color:#737e8b;font-size:11px}
      @media print{body{margin:16mm}.no-print{display:none}}
    </style></head><body>
    <div class="top"><div><h1>Quotation</h1><h2>${escapeHtml(quote.workspaceName)}</h2></div><div><strong>${escapeHtml(quote.quoteNo)} · v${quote.version}</strong><br>${escapeHtml(quote.status)}</div></div>
    <div class="meta"><div><span>Customer</span><br><strong>${escapeHtml(quote.customer.name)}</strong></div><div><span>Valid until</span><br><strong>${escapeHtml(formatDate(quote.validUntil.slice(0, 10)))}</strong></div>
      <div><span>Prepared by</span><br><strong>${escapeHtml(quote.createdByName)}</strong></div><div><span>Reference</span><br><strong>${escapeHtml(quote.inquiryReference || "—")}</strong></div></div>
    <table><thead><tr><th>Item</th><th>Carton / board specification</th><th class="number">Quantity</th><th class="number">Unit price</th><th class="number">Line total</th></tr></thead><tbody>${lines}</tbody></table>
    <div class="total"><span>Quote total</span><span>${escapeHtml(formatQuoteAmount(quote.totalPrice, quote.currency))}</span></div>
    ${quote.notes ? `<div class="notes"><strong>Notes</strong><br>${escapeHtml(quote.notes)}</div>` : ""}
    <div class="footer">Generated from ${escapeHtml(quote.workspaceName)}.</div>
    <script>window.addEventListener("load",()=>window.print());</script></body></html>`);
  printWindow.document.close();
}

function formatInvoiceUnitPrice(amount: string, currency: string): string {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(Number(amount) || 0);
}

function quoteLineSpec(line: ProductionDashboardQuoteLine): string {
  const board = [line.topLiner, line.medium, line.bottomLiner].filter(Boolean).join("/");
  return [line.boxType, board, `${line.length} × ${line.width} × ${line.height} ${line.unit}`]
    .filter(Boolean)
    .join(" · ");
}

type ProductionDeliveryRouteOption = {
  id: string;
  name: string;
  destination: string;
};

type ProductionDeliveryDriverOption = {
  id: string;
  name: string;
  phone: string;
  licenseNumber: string;
};

type ProductionDeliveryVehicleOption = {
  id: string;
  registration: string;
  makeModel: string;
  capacity: string;
};

function isProductionDeliveryRouteOption(value: unknown): value is ProductionDeliveryRouteOption {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.destination === "string";
}

function isProductionDeliveryDriverOption(value: unknown): value is ProductionDeliveryDriverOption {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.phone === "string" &&
    typeof value.licenseNumber === "string";
}

function isProductionDeliveryVehicleOption(value: unknown): value is ProductionDeliveryVehicleOption {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.registration === "string" &&
    typeof value.makeModel === "string" &&
    typeof value.capacity === "string";
}

function WarehouseDispatchBoard({
  workspaces,
  jobs,
  schedules,
  warehousePallets,
  dispatches,
  preferredWorkspaceId,
  defaultUnitsPerBundle = DEFAULT_WAREHOUSE_UNITS_PER_BUNDLE,
  defaultBundlesPerPallet = DEFAULT_WAREHOUSE_BUNDLES_PER_PALLET,
  canEdit,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  jobs: ProductionDashboardJob[];
  schedules: ProductionDashboardSchedule[];
  warehousePallets: ProductionDashboardWarehousePallet[];
  dispatches: ProductionDashboardDispatch[];
  preferredWorkspaceId: string;
  defaultUnitsPerBundle: number;
  defaultBundlesPerPallet: number;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const [receipt, setReceipt] = useState({
    jobId: "",
    quantity: "",
    unitsPerBundle: String(defaultUnitsPerBundle),
    bundlesPerPallet: String(defaultBundlesPerPallet),
    location: "",
    notes: "",
  });
  const [dispatchJobId, setDispatchJobId] = useState("");
  const [dispatchQuantities, setDispatchQuantities] = useState<Record<string, string>>({});
  const [dispatchForm, setDispatchForm] = useState({
    vehicleId: "",
    driverId: "",
    routeId: "",
    notes: "",
  });
  const [deliveryAssets, setDeliveryAssets] = useState<{
    workspaceId: string;
    routes: ProductionDeliveryRouteOption[];
    drivers: ProductionDeliveryDriverOption[];
    vehicles: ProductionDeliveryVehicleOption[];
    error: string;
  }>({ workspaceId: "", routes: [], drivers: [], vehicles: [], error: "" });
  const [recentReceiptBreakdown, setRecentReceiptBreakdown] =
    useState<RecentWarehouseReceiptPallet[] | null>(null);
  const [deliveryDispatchId, setDeliveryDispatchId] = useState("");
  const [deliveryForm, setDeliveryForm] = useState({ receivedBy: "", deliveryNotes: "" });
  const [selectedNoteId, setSelectedNoteId] = useState("");
  const [selectedLabelId, setSelectedLabelId] = useState("");
  const palletLabelDialogRef = useRef<HTMLDialogElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const hasDeliveryAssetsForWorkspace = deliveryAssets.workspaceId === workspaceId;
  const deliveryRoutes = hasDeliveryAssetsForWorkspace ? deliveryAssets.routes : [];
  const deliveryDrivers = hasDeliveryAssetsForWorkspace ? deliveryAssets.drivers : [];
  const deliveryVehicles = hasDeliveryAssetsForWorkspace ? deliveryAssets.vehicles : [];
  const deliveryAssetsError = hasDeliveryAssetsForWorkspace ? deliveryAssets.error : "";
  const deliveryAssetsLoading = Boolean(workspaceId) && canEdit && !hasDeliveryAssetsForWorkspace;

  useEffect(() => {
    let active = true;
    if (!workspaceId || !canEdit) {
      return () => {
        active = false;
      };
    }

    requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/warehouse/delivery-assets`,
      { method: "GET" },
    )
      .then((result) => {
        if (
          !Array.isArray(result.routes) ||
          !result.routes.every(isProductionDeliveryRouteOption) ||
          !Array.isArray(result.drivers) ||
          !result.drivers.every(isProductionDeliveryDriverOption) ||
          !Array.isArray(result.vehicles) ||
          !result.vehicles.every(isProductionDeliveryVehicleOption)
        ) {
          throw new Error("The server returned invalid delivery records.");
        }
        if (active) {
          setDeliveryAssets({
            workspaceId,
            routes: result.routes,
            drivers: result.drivers,
            vehicles: result.vehicles,
            error: "",
          });
        }
      })
      .catch((error) => {
        if (active) {
          setDeliveryAssets({
            workspaceId,
            routes: [],
            drivers: [],
            vehicles: [],
            error: error instanceof Error ? error.message : "Could not load delivery records.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [workspaceId, canEdit]);

  const workspaceJobs = jobs.filter((job) => job.workspaceId === workspaceId);
  const workspacePallets = warehousePallets.filter(
    (pallet) => pallet.workspaceId === workspaceId,
  );
  const workspaceDispatches = dispatches.filter(
    (dispatch) => dispatch.workspaceId === workspaceId,
  );
  const selectedDispatchJob = workspaceJobs.find((job) => job.id === dispatchJobId);
  const selectedReceiptJob = workspaceJobs.find((job) => job.id === receipt.jobId);
  const selectedPackingSchedule = selectedReceiptJob
    ? schedules.find((schedule) =>
      schedule.workspaceId === workspaceId &&
      schedule.jobId === selectedReceiptJob.id &&
      schedule.operation === "Packing" &&
      schedule.status === "COMPLETED",
    )
    : undefined;
  const packedQuantity = selectedPackingSchedule?.actualGoodQty ?? 0;
  const receivedForSelectedJob = selectedReceiptJob
    ? workspacePallets
      .filter((pallet) => pallet.jobId === selectedReceiptJob.id)
      .reduce((total, pallet) => total + pallet.quantityReceived, 0)
    : 0;
  const remainingForSelectedJob = selectedReceiptJob?.orderQty !== null &&
    selectedReceiptJob?.orderQty !== undefined
    ? receivableFinishedGoodsQuantity(
      selectedReceiptJob.orderQty,
      packedQuantity,
      receivedForSelectedJob,
    )
    : undefined;
  const receiptQuantity = Number(receipt.quantity);
  const unitsPerBundle = Number(receipt.unitsPerBundle);
  const bundlesPerPallet = Number(receipt.bundlesPerPallet);
  const palletCapacity = unitsPerBundle * bundlesPerPallet;
  const palletCountPreview = Number.isSafeInteger(receiptQuantity) &&
    receiptQuantity > 0 &&
    Number.isSafeInteger(palletCapacity) &&
    palletCapacity > 0
    ? Math.ceil(receiptQuantity / palletCapacity)
    : null;
  const exceedsPalletLimit = palletCountPreview !== null &&
    palletCountPreview > MAX_WAREHOUSE_PALLETS_PER_RECEIPT;
  const isSelectedJobAtReceiptLimit = Boolean(
    selectedReceiptJob && remainingForSelectedJob === 0,
  );
  const dispatchPallets = workspacePallets.filter(
    (pallet) => pallet.jobId === dispatchJobId && pallet.quantityAvailable > 0,
  );
  const selectedNote = workspaceDispatches.find((dispatch) => dispatch.id === selectedNoteId);
  const selectedLabel = workspacePallets.find((pallet) => pallet.id === selectedLabelId);

  useEffect(() => {
    const dialog = palletLabelDialogRef.current;
    if (!dialog) return;
    if (selectedLabel && !dialog.open) dialog.showModal();
    if (!selectedLabel && dialog.open) dialog.close();
  }, [selectedLabel]);

  const changeWorkspace = (nextWorkspaceId: string) => {
    setWorkspaceId(nextWorkspaceId);
    setDispatchForm({ vehicleId: "", driverId: "", routeId: "", notes: "" });
    setReceipt({
      jobId: "",
      quantity: "",
      unitsPerBundle: String(defaultUnitsPerBundle),
      bundlesPerPallet: String(defaultBundlesPerPallet),
      location: "",
      notes: "",
    });
    setDispatchJobId("");
    setDispatchQuantities({});
    setDispatchForm({ vehicleId: "", driverId: "", routeId: "", notes: "" });
    setDeliveryDispatchId("");
    setSelectedNoteId("");
    setSelectedLabelId("");
    setRecentReceiptBreakdown(null);
    setStatus("");
    setHasError(false);
  };

  const receivePallet = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSelectedJobAtReceiptLimit) return;
    setIsSaving(true);
    setRecentReceiptBreakdown(null);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/warehouse/pallets`,
        { method: "POST", body: JSON.stringify(receipt) },
      );
      if (!isRecord(result) || !Array.isArray(result.pallets) || !result.pallets.length) {
        throw new Error("The server returned an invalid warehouse receipt.");
      }
      const palletBreakdown = result.pallets.map((pallet) => {
        if (
          !isRecord(pallet) ||
          typeof pallet.palletNo !== "string" ||
          typeof pallet.quantityReceived !== "number" ||
          !Number.isSafeInteger(pallet.quantityReceived) ||
          typeof pallet.bundleCount !== "number" ||
          !Number.isSafeInteger(pallet.bundleCount) ||
          typeof pallet.unitsPerBundle !== "number" ||
          !Number.isSafeInteger(pallet.unitsPerBundle) ||
          pallet.quantityReceived < 1 ||
          pallet.bundleCount < 1 ||
          pallet.unitsPerBundle < 1
        ) {
          throw new Error("The server returned an invalid pallet bundle breakdown.");
        }
        return {
          palletNo: pallet.palletNo,
          quantityReceived: pallet.quantityReceived,
          bundleCount: pallet.bundleCount,
          unitsPerBundle: pallet.unitsPerBundle,
        };
      });
      notifyToast(
        palletBreakdown.length === 1
          ? `Pallet ${palletBreakdown[0].palletNo} received into the warehouse.`
          : `${palletBreakdown.length} pallets received into the warehouse.`,
      );
      setRecentReceiptBreakdown(palletBreakdown);
      setReceipt((current) => ({ ...current, quantity: "", notes: "" }));
      onSaved();
    } catch (error) {
      setStatus(`Could not receive finished goods: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const submitDispatch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const lines = dispatchPalletsFromForm();
    if (!selectedDispatchJob || !lines.length) return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/warehouse/dispatches`,
        {
          method: "POST",
          body: JSON.stringify({ ...dispatchForm, jobId: selectedDispatchJob.id, lines }),
        },
      );
      const dispatch = isRecord(result.dispatch) ? result.dispatch : null;
      notifyToast(
        typeof dispatch?.deliveryNoteNo === "string"
          ? `Dispatch created. Delivery note ${dispatch.deliveryNoteNo} is ready to print.`
          : "Finished goods dispatched.",
      );
      setDispatchQuantities({});
      setDispatchForm({ vehicleId: "", driverId: "", routeId: "", notes: "" });
      onSaved();
    } catch (error) {
      setStatus(`Could not dispatch pallets: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  function dispatchPalletsFromForm() {
    return Object.entries(dispatchQuantities)
      .filter(([, quantity]) => Number(quantity) > 0)
      .map(([palletId, quantity]) => ({ palletId, quantity }));
  }

  const recordDelivery = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deliveryDispatchId) return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/warehouse/dispatches/${encodeURIComponent(deliveryDispatchId)}`,
        { method: "PATCH", body: JSON.stringify(deliveryForm) },
      );
      notifyToast("Delivery acknowledgement recorded.");
      setDeliveryDispatchId("");
      setDeliveryForm({ receivedBy: "", deliveryNotes: "" });
      onSaved();
    } catch (error) {
      setStatus(`Could not confirm delivery: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const printDocument = (target: "delivery-note" | "pallet-label") => {
    document.body.dataset.printTarget = target;
    window.print();
  };

  return (
    <div className="production-warehouse-board">
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">FINISHED GOODS</span>
            <h2>Receive cartons into warehouse</h2>
          </div>
          {workspaces.length > 1 && (
            <label className="production-workspace-filter">
              <span>Workspace</span>
              <select onChange={(event) => changeWorkspace(event.target.value)} value={workspaceId}>
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className="production-reel-explainer">
          Receiving requires a completed Packing report, a passing final inspection, and no open nonconformances. Set bundle and pallet sizes below; each pallet gets a traceable label.
        </p>
        {canEdit ? <form className="production-reel-form" onSubmit={receivePallet}>
          <div className="production-reel-form-grid">
            <label className="production-order-booking-field">
              <span>Production job</span>
              <select
                onChange={(event) => {
                  const jobId = event.currentTarget.value;
                  const job = workspaceJobs.find((candidate) => candidate.id === jobId);
                  const packingSchedule = job && schedules.find((schedule) =>
                    schedule.workspaceId === workspaceId &&
                    schedule.jobId === job.id &&
                    schedule.operation === "Packing" &&
                    schedule.status === "COMPLETED",
                  );
                  const packedQuantity = packingSchedule?.actualGoodQty ?? 0;
                  const alreadyReceived = job
                    ? workspacePallets
                      .filter((pallet) => pallet.jobId === job.id)
                      .reduce((total, pallet) => total + pallet.quantityReceived, 0)
                    : 0;
                  const remainingQuantity = job?.orderQty !== null &&
                    job?.orderQty !== undefined
                    ? receivableFinishedGoodsQuantity(
                      job.orderQty,
                      packedQuantity,
                      alreadyReceived,
                    )
                    : 0;
                  setReceipt((current) => ({
                    ...current,
                    jobId,
                    quantity: remainingQuantity > 0
                      ? String(remainingQuantity)
                      : "",
                  }));
                }}
                required
                value={receipt.jobId}
              >
                <option value="">Select job</option>
                {workspaceJobs.filter((job) => job.orderQty).map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.jobNo} · {job.jobName} · {job.customer}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Finished quantity</span>
              <small>Defaults to the unreceived quantity reported by Packing.</small>
              <input
                disabled={isSelectedJobAtReceiptLimit}
                max={remainingForSelectedJob && remainingForSelectedJob > 0
                  ? Math.min(remainingForSelectedJob, 100_000_000)
                  : 100_000_000}
                min="1"
                onChange={(event) => setReceipt((current) => ({ ...current, quantity: event.target.value }))}
                required
                step="1"
                type="number"
                value={receipt.quantity}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Cartons per bundle</span>
              <input
                max={MAX_WAREHOUSE_PACKING_SIZE}
                min="1"
                onChange={(event) => setReceipt((current) => ({
                  ...current,
                  unitsPerBundle: event.target.value,
                }))}
                required
                step="1"
                type="number"
                value={receipt.unitsPerBundle}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Bundles per pallet</span>
              <input
                max={MAX_WAREHOUSE_PACKING_SIZE}
                min="1"
                onChange={(event) => setReceipt((current) => ({
                  ...current,
                  bundlesPerPallet: event.target.value,
                }))}
                required
                step="1"
                type="number"
                value={receipt.bundlesPerPallet}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Warehouse bay / location</span>
              <input
                maxLength={120}
                onChange={(event) => setReceipt((current) => ({ ...current, location: event.target.value }))}
                required
                value={receipt.location}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Receipt notes</span>
              <input
                maxLength={500}
                onChange={(event) => setReceipt((current) => ({ ...current, notes: event.target.value }))}
                value={receipt.notes}
              />
            </label>
          </div>
          <div className="production-supply-form-actions">
            <span>
              {exceedsPalletLimit
                ? `A receipt can create at most ${MAX_WAREHOUSE_PALLETS_PER_RECEIPT} pallets. Increase capacity or split the receipt.`
                : palletCountPreview !== null
                  ? `This receipt will create ${palletCountPreview} pallet${palletCountPreview === 1 ? "" : "s"}. Final bundles and pallets may be partial.`
                  : "Final bundles and pallets may be partial."}
            </span>
            <button
              className="production-text-action"
              onClick={() => setReceipt((current) => ({
                ...current,
                unitsPerBundle: String(defaultUnitsPerBundle),
                bundlesPerPallet: String(defaultBundlesPerPallet),
              }))}
              type="button"
            >
              Reset packing defaults
            </button>
          </div>
          <div className="production-supply-form-actions">
            <span>
              {selectedReceiptJob && !selectedPackingSchedule
                ? "Complete and report the Packing operation before warehouse receipt."
                : isSelectedJobAtReceiptLimit
                  ? "No packed quantity remains available for warehouse receipt."
                : "Receipt quantity is limited to reported packed output and the remaining order quantity."}
            </span>
            <button
              className="production-primary-button"
              disabled={
                isSaving ||
                !workspaceJobs.length ||
                isSelectedJobAtReceiptLimit ||
                exceedsPalletLimit
              }
              type="submit"
            >
              {isSaving ? "Receiving…" : "Receive finished goods"}
            </button>
          </div>
        </form> : (
          <p className="production-chart-empty">Read-only dispatch access. You can review warehouse stock and shipment records.</p>
        )}
        {recentReceiptBreakdown && (
          <div
            aria-live="polite"
            className="production-warehouse-receipt-breakdown"
            role="status"
          >
            <h3>Latest receipt bundle breakdown</h3>
            <ul className="production-supply-compact-list">
              {recentReceiptBreakdown.map((pallet) => {
                const fullBundles = Math.floor(
                  pallet.quantityReceived / pallet.unitsPerBundle,
                );
                const partialBundleQuantity =
                  pallet.quantityReceived % pallet.unitsPerBundle;
                return (
                  <li key={pallet.palletNo}>
                    <span>
                      <strong>{pallet.palletNo}</strong> · {pallet.quantityReceived.toLocaleString("en-KE")} cartons · {pallet.bundleCount} bundle{pallet.bundleCount === 1 ? "" : "s"}
                    </span>
                    <small>
                      {fullBundles > 0 && `${fullBundles} full × ${pallet.unitsPerBundle} cartons`}
                      {fullBundles > 0 && partialBundleQuantity > 0 && " + "}
                      {partialBundleQuantity > 0 &&
                        `1 partial × ${partialBundleQuantity} cartons`}
                    </small>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {status && <p className="production-quote-message" role={hasError ? "alert" : "status"}>{status}</p>}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">PALLET REGISTER</span>
            <h2>Warehouse stock by location</h2>
          </div>
          <span className="production-panel-total">
            {workspacePallets.reduce((total, pallet) => total + pallet.quantityAvailable, 0).toLocaleString("en-KE")} units available
          </span>
        </div>
        {workspacePallets.length ? (
          <div className="production-table-scroll">
            <table className="production-jobs-table production-warehouse-table">
              <thead>
                <tr>
                  <th>Pallet label / bundles</th>
                  <th>Job / Customer</th>
                  <th>Bay / location</th>
                  <th className="production-number-cell">Available / received</th>
                  <th>Received</th>
                  <th><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {workspacePallets.map((pallet) => {
                  const bundleSummary = getWarehousePalletBundleSummary(pallet);
                  return (
                    <tr key={pallet.id}>
                      <td>
                        <strong>{pallet.palletNo}</strong>
                        {bundleSummary && <small>{bundleSummary}</small>}
                      </td>
                      <td>{pallet.jobNo} · {pallet.jobName}<small>{pallet.customer}</small></td>
                      <td>{pallet.location}</td>
                      <td className="production-number-cell">
                        {pallet.quantityAvailable.toLocaleString("en-KE")} / {pallet.quantityReceived.toLocaleString("en-KE")} units
                      </td>
                      <td>{new Date(pallet.receivedAt).toLocaleDateString("en-KE")}</td>
                      <td>
                        <button className="production-table-action" onClick={() => setSelectedLabelId(pallet.id)} type="button">
                          Print pallet label
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiPackage /></span>
            <h3>No finished goods in warehouse</h3>
            <p>Final-QC-released pallets will appear here with their storage bay and available quantity.</p>
          </div>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">DELIVERY PLANNING</span>
            <h2>Pack and dispatch a customer order</h2>
          </div>
        </div>
        {canEdit ? <form className="production-reel-form" onSubmit={submitDispatch}>
          {deliveryAssetsError && (
            <p className="production-order-booking-error" role="alert">
              Could not load delivery records: {deliveryAssetsError}
            </p>
          )}
          {(deliveryDrivers.length === 0 || deliveryVehicles.length === 0) && !deliveryAssetsLoading && (
            <p className="production-quote-message" role="status">
              A company owner must register at least one driver and vehicle in Company Workspace before dispatch.
            </p>
          )}
          <div className="production-warehouse-form-grid">
            <label className="production-order-booking-field">
              <span>Job / delivery</span>
              <select
                onChange={(event) => {
                  setDispatchJobId(event.target.value);
                  setDispatchQuantities({});
                }}
                required
                value={dispatchJobId}
              >
                <option value="">Select job</option>
                {workspaceJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.jobNo} · {job.customer} · Due {job.deliveryDate || "date not set"}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Vehicle registration</span>
              <select
                disabled={deliveryAssetsLoading || deliveryVehicles.length === 0}
                onChange={(event) => setDispatchForm((current) => ({ ...current, vehicleId: event.target.value }))}
                required
                value={dispatchForm.vehicleId}
              >
                <option value="">
                  {deliveryAssetsLoading ? "Loading vehicles…" : "Select registered vehicle"}
                </option>
                {deliveryVehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.registration} · {vehicle.makeModel} · {vehicle.capacity}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Driver</span>
              <select
                disabled={deliveryAssetsLoading || deliveryDrivers.length === 0}
                onChange={(event) => setDispatchForm((current) => ({ ...current, driverId: event.target.value }))}
                required
                value={dispatchForm.driverId}
              >
                <option value="">
                  {deliveryAssetsLoading ? "Loading drivers…" : "Select registered driver"}
                </option>
                {deliveryDrivers.map((driver) => (
                  <option key={driver.id} value={driver.id}>
                    {driver.name} · {driver.phone}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Route / destination</span>
              <select
                disabled={deliveryAssetsLoading || deliveryRoutes.length === 0}
                onChange={(event) => setDispatchForm((current) => ({ ...current, routeId: event.target.value }))}
                value={dispatchForm.routeId}
              >
                <option value="">No route selected</option>
                {deliveryRoutes.map((route) => (
                  <option key={route.id} value={route.id}>
                    {route.name} · {route.destination}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {selectedDispatchJob && (
            <div className="production-warehouse-pallet-picklist">
              <div className="production-panel-heading">
                <div>
                  <span className="production-panel-kicker">PACKING LIST</span>
                  <h3>{selectedDispatchJob.jobNo} · {selectedDispatchJob.customer}</h3>
                </div>
              </div>
              {dispatchPallets.length ? dispatchPallets.map((pallet) => (
                <label className="production-warehouse-pallet-option" key={pallet.id}>
                  <span>
                    <strong>{pallet.palletNo}</strong>
                    <small>{pallet.location} · {pallet.quantityAvailable.toLocaleString("en-KE")} units available</small>
                  </span>
                  <input
                    aria-label={`Quantity from ${pallet.palletNo}`}
                    max={pallet.quantityAvailable}
                    min="0"
                    onChange={(event) => setDispatchQuantities((current) => ({
                      ...current,
                      [pallet.id]: event.target.value,
                    }))}
                    step="1"
                    type="number"
                    value={dispatchQuantities[pallet.id] ?? ""}
                  />
                </label>
              )) : (
                <p className="production-chart-empty">No available pallets are currently assigned to this job.</p>
              )}
            </div>
          )}
          <label className="production-order-booking-field">
            <span>Dispatch notes</span>
            <textarea
              maxLength={500}
              onChange={(event) => setDispatchForm((current) => ({ ...current, notes: event.target.value }))}
              value={dispatchForm.notes}
            />
          </label>
          <div className="production-supply-form-actions">
            <span>Select pallet quantities to create a delivery note and reduce warehouse stock.</span>
            <button
              className="production-primary-button"
              disabled={isSaving || !dispatchPalletsFromForm().length || !selectedDispatchJob}
              type="submit"
            >
              {isSaving ? "Dispatching…" : "Create dispatch"}
            </button>
          </div>
        </form> : (
          <p className="production-chart-empty">Dispatch creation is disabled for your access level.</p>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">SHIPMENT REGISTER</span>
            <h2>Dispatches and proof of delivery</h2>
          </div>
          <span className="production-panel-total">{workspaceDispatches.length} dispatches</span>
        </div>
        {workspaceDispatches.length ? (
          <div className="production-warehouse-dispatch-list">
            {workspaceDispatches.map((dispatch) => (
              <article className="production-warehouse-dispatch-card" key={dispatch.id}>
                <div className="production-warehouse-dispatch-heading">
                  <div>
                    <strong>{dispatch.deliveryNoteNo}</strong>
                    <span>{dispatch.jobNo} · {dispatch.jobName} · {dispatch.customer}</span>
                  </div>
                  <span className={`production-schedule-status${dispatch.status === "DELIVERED" ? " status-completed" : ""}`}>
                    {dispatch.status}
                  </span>
                </div>
                <div className="production-warehouse-dispatch-meta">
                  <span>{dispatch.vehicleRegistration} · {dispatch.driverName}</span>
                  <span>{dispatch.route || "No route recorded"}</span>
                  <span>{dispatch.lines.reduce((total, line) => total + line.quantity, 0).toLocaleString("en-KE")} units · {dispatch.lines.length} pallets</span>
                  <span>{new Date(dispatch.dispatchedAt).toLocaleString("en-KE")}</span>
                </div>
                <div className="production-warehouse-dispatch-actions">
                  <button className="production-table-action" onClick={() => setSelectedNoteId(dispatch.id)} type="button">
                    View / print delivery note
                  </button>
                  {canEdit && dispatch.status === "DISPATCHED" && (
                    <button
                      className="production-table-action"
                      onClick={() => {
                        setDeliveryDispatchId(dispatch.id);
                        setDeliveryForm({ receivedBy: "", deliveryNotes: "" });
                      }}
                      type="button"
                    >
                      Record delivery acknowledgement
                    </button>
                  )}
                  {dispatch.status === "DELIVERED" && (
                    <span className="production-warehouse-recipient">
                      Received by {dispatch.receivedBy} · {dispatch.deliveredAt ? new Date(dispatch.deliveredAt).toLocaleString("en-KE") : ""}
                    </span>
                  )}
                </div>
                {canEdit && deliveryDispatchId === dispatch.id && (
                  <form className="production-warehouse-delivery-form" onSubmit={recordDelivery}>
                    <label className="production-order-booking-field">
                      <span>Recipient / typed acknowledgement</span>
                      <input
                        maxLength={120}
                        onChange={(event) => setDeliveryForm((current) => ({ ...current, receivedBy: event.target.value }))}
                        required
                        value={deliveryForm.receivedBy}
                      />
                    </label>
                    <label className="production-order-booking-field">
                      <span>Proof-of-delivery notes</span>
                      <textarea
                        maxLength={500}
                        onChange={(event) => setDeliveryForm((current) => ({ ...current, deliveryNotes: event.target.value }))}
                        value={deliveryForm.deliveryNotes}
                      />
                    </label>
                    <div className="production-supply-form-actions">
                      <button className="production-table-action" onClick={() => setDeliveryDispatchId("")} type="button">Cancel</button>
                      <button className="production-primary-button" disabled={isSaving} type="submit">
                        {isSaving ? "Saving…" : "Confirm delivery"}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="production-chart-empty">Dispatches and their delivery notes will be listed here.</p>
        )}
      </section>

      {selectedNote && (
        <section className="production-delivery-note">
          <div className="production-delivery-note-heading">
            <div>
              <span>PACKSTUDIO · DELIVERY NOTE</span>
              <h2>{selectedNote.deliveryNoteNo}</h2>
            </div>
            <button className="production-primary-button production-no-print" onClick={() => printDocument("delivery-note")} type="button">
              Print delivery note
            </button>
          </div>
          <dl className="production-delivery-note-details">
            <div><dt>Customer</dt><dd>{selectedNote.customer}</dd></div>
            <div><dt>Job</dt><dd>{selectedNote.jobNo} · {selectedNote.jobName}</dd></div>
            <div><dt>Dispatch reference</dt><dd>{selectedNote.dispatchNo}</dd></div>
            <div><dt>Vehicle / driver</dt><dd>{selectedNote.vehicleRegistration} · {selectedNote.driverName}</dd></div>
            <div><dt>Route</dt><dd>{selectedNote.route || "—"}</dd></div>
            <div><dt>Dispatched</dt><dd>{new Date(selectedNote.dispatchedAt).toLocaleString("en-KE")}</dd></div>
          </dl>
          <table className="production-delivery-note-table">
            <thead><tr><th>Pallet</th><th>Warehouse location</th><th>Quantity</th></tr></thead>
            <tbody>
              {selectedNote.lines.map((line) => (
                <tr key={line.palletId}><td>{line.palletNo}</td><td>{line.location}</td><td>{line.quantity.toLocaleString("en-KE")}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th colSpan={2}>Total units</th><th>{selectedNote.lines.reduce((total, line) => total + line.quantity, 0).toLocaleString("en-KE")}</th></tr>
            </tfoot>
          </table>
          {selectedNote.status === "DELIVERED" && (
            <p className="production-delivery-note-signature">
              Received by: <strong>{selectedNote.receivedBy}</strong>
              {selectedNote.deliveryNotes && <span>{selectedNote.deliveryNotes}</span>}
            </p>
          )}
        </section>
      )}
      <dialog
        aria-labelledby="production-pallet-label-dialog-title"
        className="production-artwork-history-dialog production-pallet-label-dialog"
        onCancel={(event) => {
          event.preventDefault();
          setSelectedLabelId("");
        }}
        ref={palletLabelDialogRef}
      >
        {selectedLabel && (
          <div>
            <header className="production-artwork-history-heading production-no-print">
              <div>
                <span className="production-panel-kicker">PALLET LABEL</span>
                <h2 id="production-pallet-label-dialog-title">Label preview</h2>
              </div>
              <div className="production-artwork-history-actions">
                <button
                  aria-label="Close pallet label preview"
                  className="production-table-action"
                  onClick={() => setSelectedLabelId("")}
                  type="button"
                >
                  Close
                </button>
              </div>
            </header>
            <section className="production-pallet-label">
              <div>
                <span>PACKSTUDIO · FINISHED GOODS</span>
                <h2>{selectedLabel.palletNo}</h2>
              </div>
              <dl>
                <div><dt>Job</dt><dd>{selectedLabel.jobNo} · {selectedLabel.jobName}</dd></div>
                <div><dt>Customer</dt><dd>{selectedLabel.customer}</dd></div>
                <div><dt>Location</dt><dd>{selectedLabel.location}</dd></div>
                <div><dt>Available / received</dt><dd>{selectedLabel.quantityAvailable.toLocaleString("en-KE")} / {selectedLabel.quantityReceived.toLocaleString("en-KE")} units</dd></div>
                {getWarehousePalletBundleSummary(selectedLabel) && (
                  <div><dt>Bundle breakdown</dt><dd>{getWarehousePalletBundleSummary(selectedLabel)}</dd></div>
                )}
                <div><dt>Received</dt><dd>{new Date(selectedLabel.receivedAt).toLocaleDateString("en-KE")}</dd></div>
              </dl>
              <button className="production-primary-button production-no-print" onClick={() => printDocument("pallet-label")} type="button">
                Print pallet label
              </button>
            </section>
          </div>
        )}
      </dialog>
    </div>
  );
}

function MachineViewerPinSettings({
  machine,
  workspaceId,
  onSaved,
}: {
  machine: ProductionDashboardMachine;
  workspaceId: string;
  onSaved: () => void;
}) {
  const [pin, setPin] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const updatePin = async (value: string, reset: boolean) => {
    setIsSaving(true);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/assets/${encodeURIComponent(machine.id)}/viewer-pin`,
        {
          method: "PATCH",
          body: JSON.stringify(reset ? { reset: true } : { pin: value }),
        },
      );
      if (result.updated !== true) throw new Error("Machine PIN was not updated.");
      setPin("");
      notifyToast(
        reset
          ? `${machine.machineNo} PIN reset to ${DEFAULT_MACHINE_VIEWER_PIN}.`
          : `${machine.machineNo} PIN updated.`,
      );
      onSaved();
    } catch (error) {
      notifyToast(
        error instanceof Error ? error.message : "Could not update machine PIN.",
        "error",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="production-machine-viewer-pin-settings">
      <h5>Viewer PIN</h5>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void updatePin(pin, false);
        }}
      >
        <label>
          <span>Set six-digit PIN</span>
          <input
            autoComplete="new-password"
            disabled={isSaving}
            inputMode="numeric"
            maxLength={6}
            onChange={(event) => setPin(event.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
            pattern="[0-9]{6}"
            required
            type="password"
            value={pin}
          />
        </label>
        <div>
          <button disabled={isSaving || pin.length !== 6} type="submit">
            Save PIN
          </button>
          <button
            disabled={isSaving}
            onClick={() => {
              if (window.confirm(`Reset ${machine.machineNo}'s viewer PIN to ${DEFAULT_MACHINE_VIEWER_PIN}?`)) {
                void updatePin("", true);
              }
            }}
            type="button"
          >
            Reset to {DEFAULT_MACHINE_VIEWER_PIN}
          </button>
        </div>
      </form>
    </section>
  );
}

function MaintenanceBoard({
  workspaces,
  machines,
  maintenancePlans,
  maintenanceTickets,
  materials,
  preferredWorkspaceId,
  canManageMachineViewerPins,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  machines: ProductionDashboardMachine[];
  maintenancePlans: ProductionDashboardMaintenancePlan[];
  maintenanceTickets: ProductionDashboardMaintenanceTicket[];
  materials: ProductionDashboardMaterial[];
  preferredWorkspaceId: string;
  canManageMachineViewerPins: boolean;
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const orgMachines = machines.filter((machine) => machine.workspaceId === workspaceId);
  const machineLocations = [...new Set(
    orgMachines.map((machine) => machine.location.trim()).filter(Boolean),
  )].sort((left, right) => left.localeCompare(right));
  const [machineLocationChoice, setMachineLocationChoice] = useState("");
  const [newMachineLocation, setNewMachineLocation] = useState("");
  const orgPlans = maintenancePlans.filter((plan) => plan.workspaceId === workspaceId);
  const orgTickets = maintenanceTickets.filter((ticket) => ticket.workspaceId === workspaceId);
  const orgMaterials = materials.filter(
    (material) => material.workspaceId === workspaceId &&
      material.active &&
      material.category !== "PAPER",
  );
  const openTicketCount = orgTickets.filter(
    (ticket) => ticket.status === "OPEN" || ticket.status === "IN_PROGRESS",
  ).length;
  const downtimeMinutes = orgTickets.reduce((total, ticket) => total + ticket.downtimeMinutes, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overduePlans = orgPlans.filter(
    (plan) => plan.active && new Date(plan.nextDueAt) < today,
  ).length;

  const showError = (error: unknown, fallback: string) => {
    notifyToast(error instanceof Error ? error.message : fallback, "error");
  };

  const createMachine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const locationChoice = String(data.get("locationChoice") ?? "");
    const location = locationChoice === "__new_location__"
      ? String(data.get("newLocation") ?? "")
      : locationChoice;
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/assets`,
        {
          method: "POST",
          body: JSON.stringify({
            name: String(data.get("name") ?? ""),
            machineType: String(data.get("machineType") ?? ""),
            workCenter: String(data.get("workCenter") ?? ""),
            location,
          }),
        },
      );
      form.reset();
      setMachineLocationChoice("");
      setNewMachineLocation("");
      notifyToast("Machine registered.");
      onSaved();
    } catch (error) {
      showError(error, "Could not register machine.");
    }
  };

  const createPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/schedules`,
        {
          method: "POST",
          body: JSON.stringify({
            machineId: String(data.get("machineId") ?? ""),
            taskName: String(data.get("taskName") ?? ""),
            intervalDays: String(data.get("intervalDays") ?? ""),
            nextDueAt: String(data.get("nextDueAt") ?? ""),
            instructions: String(data.get("instructions") ?? ""),
          }),
        },
      );
      form.reset();
      notifyToast("Preventive maintenance plan created.");
      onSaved();
    } catch (error) {
      showError(error, "Could not create preventive plan.");
    }
  };

  const createTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ticketType = String(data.get("ticketType") ?? "");
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/tickets`,
        {
          method: "POST",
          body: JSON.stringify({
            machineId: String(data.get("machineId") ?? ""),
            ticketType,
            planId: ticketType === "PREVENTIVE" ? String(data.get("planId") ?? "") : "",
            jobId: "",
            operationScheduleId: "",
            priority: String(data.get("priority") ?? ""),
            description: String(data.get("description") ?? ""),
            downtimeMinutes: String(data.get("downtimeMinutes") ?? "0"),
          }),
        },
      );
      form.reset();
      notifyToast("Maintenance ticket opened.");
      onSaved();
    } catch (error) {
      showError(error, "Could not open maintenance ticket.");
    }
  };

  const updateTicket = async (event: FormEvent<HTMLFormElement>, ticket: ProductionDashboardMaintenanceTicket) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/tickets/${encodeURIComponent(ticket.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: String(data.get("status") ?? ""),
            resolution: String(data.get("resolution") ?? ""),
            downtimeMinutes: String(data.get("downtimeMinutes") ?? ""),
          }),
        },
      );
      notifyToast(`${ticket.ticketNo} updated.`);
      onSaved();
    } catch (error) {
      showError(error, "Could not update maintenance ticket.");
    }
  };

  const issuePart = async (event: FormEvent<HTMLFormElement>, ticket: ProductionDashboardMaintenanceTicket) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/tickets/${encodeURIComponent(ticket.id)}/parts`,
        {
          method: "POST",
          body: JSON.stringify({
            materialId: String(data.get("materialId") ?? ""),
            quantity: String(data.get("quantity") ?? ""),
          }),
        },
      );
      form.reset();
      notifyToast(`Spare part issued to ${ticket.ticketNo}.`);
      onSaved();
    } catch (error) {
      showError(error, "Could not issue spare part.");
    }
  };

  const setPlanActive = async (plan: ProductionDashboardMaintenancePlan, active: boolean) => {
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/schedules/${encodeURIComponent(plan.id)}`,
        { method: "PATCH", body: JSON.stringify({ active }) },
      );
      notifyToast(`${plan.taskName} ${active ? "activated" : "paused"}.`);
      onSaved();
    } catch (error) {
      showError(error, "Could not update preventive plan.");
    }
  };

  const updateMachine = async (
    event: FormEvent<HTMLFormElement>,
    machine: ProductionDashboardMachine,
  ) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/maintenance/assets/${encodeURIComponent(machine.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: String(data.get("status") ?? ""),
            location: String(data.get("location") ?? ""),
          }),
        },
      );
      notifyToast(`${machine.machineNo} updated.`);
      onSaved();
    } catch (error) {
      showError(error, "Could not update machine.");
    }
  };

  return (
    <div className="production-board-stack production-maintenance-board">
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">CMMS · ASSET RELIABILITY</span>
            <h2>Maintenance control center</h2>
            <p>Manage equipment, preventive care, breakdowns, downtime, and spare parts.</p>
          </div>
          {workspaces.length > 1 && (
            <label>
              <span className="sr-only">Production workspace</span>
              <select value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="production-kpi-grid">
          <article className="production-kpi-card"><span>Registered machines</span><strong>{orgMachines.length}</strong></article>
          <article className="production-kpi-card"><span>Open tickets</span><strong>{openTicketCount}</strong></article>
          <article className="production-kpi-card"><span>Overdue PM plans</span><strong>{overduePlans}</strong></article>
          <article className="production-kpi-card"><span>Downtime logged</span><strong>{downtimeMinutes.toLocaleString("en-KE")} min</strong></article>
        </div>
        <h3>Register a machine</h3>
        <form
          className="production-reel-form production-maintenance-form production-maintenance-register-form"
          onSubmit={createMachine}
        >
          <label><span>Machine name</span><input name="name" required maxLength={120} /></label>
          <label>
            <span>Machine type</span>
            <select name="machineType" defaultValue="" required>
              <option value="" disabled>Select machine type</option>
              {PRODUCTION_MACHINE_TYPES.map((machineType) => (
                <option key={machineType} value={machineType}>{machineType}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Work center</span>
            <select name="workCenter" defaultValue="" required>
              <option value="" disabled>Select work center</option>
              {PRODUCTION_MACHINE_WORK_CENTERS.map((workCenter) => (
                <option key={workCenter} value={workCenter}>{workCenter}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Plant / location</span>
            <select
              name="locationChoice"
              onChange={(event) => {
                const choice = event.currentTarget.value;
                setMachineLocationChoice(choice);
                if (choice !== "__new_location__") setNewMachineLocation("");
              }}
              required
              value={machineLocationChoice}
            >
              <option value="">Select plant location</option>
              {machineLocations.map((location) => (
                <option key={location} value={location}>{location}</option>
              ))}
              <option value="__new_location__">Add a new location…</option>
            </select>
          </label>
          {machineLocationChoice === "__new_location__" && (
            <label>
              <span>New plant location</span>
              <input
                maxLength={120}
                name="newLocation"
                onChange={(event) => setNewMachineLocation(event.currentTarget.value)}
                placeholder="Enter plant location"
                required
                value={newMachineLocation}
              />
            </label>
          )}
          <p className="production-machine-asset-note">
            Asset number is generated automatically from the machine name and type.
          </p>
          <button className="production-primary-button" disabled={!workspaceId} type="submit">Register machine</button>
        </form>

        <h3>Machine register</h3>
        {orgMachines.length ? (
          <div className="production-machine-register-grid">
            {orgMachines.map((machine) => (
              <article className="production-machine-register-card" key={machine.id}>
                <div className="production-machine-register-heading">
                  <div>
                    <span className="production-panel-kicker">{machine.machineType}</span>
                    <h4>{machine.name}</h4>
                    <p>{machine.machineNo}</p>
                  </div>
                  <span className={`production-machine-status status-${machine.status.toLowerCase()}`}>
                    {machine.status}
                  </span>
                </div>
                <dl className="production-machine-register-details">
                  <div>
                    <dt>Work center</dt>
                    <dd>{machine.workCenter}</dd>
                  </div>
                  <div>
                    <dt>Plant / location</dt>
                    <dd>{machine.location || "Not set"}</dd>
                  </div>
                </dl>
                {canManageMachineViewerPins && (
                  <MachineViewerPinSettings
                    machine={machine}
                    onSaved={onSaved}
                    workspaceId={workspaceId}
                  />
                )}
                {machine.status === "MAINTENANCE" ? (
                  <p className="production-machine-maintenance-note">
                    Status is managed by the active maintenance ticket.
                  </p>
                ) : (
                  <form
                    className="production-maintenance-machine-form"
                    key={`${machine.id}:${machine.status}:${machine.location}`}
                    onSubmit={(event) => updateMachine(event, machine)}
                  >
                    <label>
                      <span>Machine status</span>
                      <select name="status" defaultValue={machine.status}>
                        <option value="ACTIVE">Active</option>
                        <option value="RETIRED">Retired</option>
                      </select>
                    </label>
                    <label>
                      <span>Plant / location</span>
                      <input name="location" defaultValue={machine.location} maxLength={120} />
                    </label>
                    <button className="production-table-action" type="submit">Save changes</button>
                  </form>
                )}
              </article>
            ))}
          </div>
        ) : <p className="production-chart-empty">No machine assets registered.</p>}

        <h3>Preventive maintenance schedule</h3>
        <form className="production-reel-form production-maintenance-form" onSubmit={createPlan}>
          <label>
            <span>Machine</span>
            <select name="machineId" required defaultValue="">
              <option value="" disabled>Select machine</option>
              {orgMachines.filter((machine) => machine.status !== "RETIRED").map((machine) => (
                <option key={machine.id} value={machine.id}>{machine.machineNo} · {machine.name}</option>
              ))}
            </select>
          </label>
          <label><span>Maintenance task</span><input name="taskName" required maxLength={160} /></label>
          <label><span>Interval (days)</span><input name="intervalDays" type="number" min="1" max="3650" required /></label>
          <label><span>Next due</span><input name="nextDueAt" type="date" required /></label>
          <label><span>Work instructions</span><input name="instructions" maxLength={1000} /></label>
          <button className="production-primary-button" disabled={!orgMachines.length} type="submit">Add PM plan</button>
        </form>

        <h3>Open maintenance ticket</h3>
        <form className="production-reel-form production-maintenance-form" onSubmit={createTicket}>
          <label>
            <span>Machine</span>
            <select name="machineId" required defaultValue="">
              <option value="" disabled>Select machine</option>
              {orgMachines.filter((machine) => machine.status !== "RETIRED").map((machine) => (
                <option key={machine.id} value={machine.id}>{machine.machineNo} · {machine.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Ticket type</span>
            <select name="ticketType" defaultValue={PRODUCTION_MAINTENANCE_TICKET_TYPES[0]}>
              {PRODUCTION_MAINTENANCE_TICKET_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <label>
            <span>Preventive plan (for PREVENTIVE)</span>
            <select name="planId" defaultValue="">
              <option value="">Select preventive plan</option>
              {orgPlans.filter((plan) => plan.active).map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.machineNo} · {plan.taskName}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Priority</span>
            <select name="priority" defaultValue="MEDIUM">
              {PRODUCTION_MAINTENANCE_PRIORITIES.map((priority) => <option key={priority} value={priority}>{priority}</option>)}
            </select>
          </label>
          <label><span>Initial downtime (minutes)</span><input name="downtimeMinutes" type="number" min="0" max="1000000" defaultValue="0" required /></label>
          <label><span>Problem / task details</span><input name="description" required maxLength={1000} /></label>
          <button className="production-primary-button" disabled={!orgMachines.length} type="submit">Open ticket</button>
        </form>
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">DUE DATE · FREQUENCY · MACHINE</span>
            <h2>Preventive plans</h2>
          </div>
          <span className="production-panel-total">{orgPlans.length} plans</span>
        </div>
        {orgPlans.length ? (
          <div className="production-table-scroll">
            <table className="production-data-table">
              <thead><tr><th>Machine</th><th>Task</th><th>Frequency</th><th>Last done</th><th>Next due</th><th>Status</th><th>Instructions</th><th>Action</th></tr></thead>
              <tbody>
                {orgPlans.map((plan) => {
                  const due = new Date(plan.nextDueAt);
                  const isOverdue = plan.active && due < today;
                  return (
                    <tr key={plan.id}>
                      <td><strong>{plan.machineNo}</strong><small>{plan.machineName}</small></td>
                      <td>{plan.taskName}</td>
                      <td>Every {plan.intervalDays} days</td>
                      <td>{plan.lastCompletedAt ? new Date(plan.lastCompletedAt).toLocaleDateString("en-KE") : "—"}</td>
                      <td>{due.toLocaleDateString("en-KE")}</td>
                      <td>{!plan.active ? "PAUSED" : isOverdue ? "OVERDUE" : "ACTIVE"}</td>
                      <td>{plan.instructions || "—"}</td>
                      <td>
                        <button className="production-table-action" onClick={() => setPlanActive(plan, !plan.active)} type="button">
                          {plan.active ? "Pause" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="production-chart-empty">No preventive maintenance plans yet.</p>}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">BREAKDOWN · PREVENTIVE · SPARE-PARTS LEDGER</span>
            <h2>Maintenance tickets</h2>
          </div>
          <span className="production-panel-total">{orgTickets.length} tickets</span>
        </div>
        {orgTickets.length ? (
          <div className="production-maintenance-tickets">
            {orgTickets.map((ticket) => {
              const canUpdate = ticket.status === "OPEN" || ticket.status === "IN_PROGRESS";
              const nextStatuses = PRODUCTION_MAINTENANCE_TICKET_STATUSES.filter((next) =>
                isProductionMaintenanceTransitionAllowed(ticket.status, next as "IN_PROGRESS" | "COMPLETED" | "CANCELLED"),
              );
              return (
                <article className="production-maintenance-ticket" key={ticket.id}>
                  <div className="production-panel-heading">
                    <div>
                      <span className="production-panel-kicker">{ticket.ticketType} · {ticket.priority}</span>
                      <h3>{ticket.ticketNo} · {ticket.machineNo} · {ticket.machineName}</h3>
                    </div>
                    <span className={`production-schedule-status status-${ticket.status.toLowerCase()}`}>{ticket.status.replaceAll("_", " ")}</span>
                  </div>
                  <p>{ticket.description}</p>
                  <div className="production-maintenance-meta">
                    <span>Downtime: {ticket.downtimeMinutes.toLocaleString("en-KE")} min</span>
                    {ticket.operation && <span>Operation: {ticket.operation}</span>}
                    {ticket.jobNo && <span>Job: {ticket.jobNo}</span>}
                    {ticket.planName && <span>PM task: {ticket.planName}</span>}
                    <span>Opened {new Date(ticket.openedAt).toLocaleString("en-KE")} by {ticket.createdByName}</span>
                  </div>
                  {ticket.resolution && <p><strong>Resolution:</strong> {ticket.resolution}</p>}
                  {ticket.parts.length > 0 && (
                    <ul className="production-tooling-events">
                      {ticket.parts.map((part) => (
                        <li key={part.id}>
                          <strong>{part.material.code} · {part.material.name} — {part.quantity} {part.material.unit}</strong>
                          <small>Issued {new Date(part.issuedAt).toLocaleString("en-KE")} by {part.issuedByName}</small>
                        </li>
                      ))}
                    </ul>
                  )}
                  {canUpdate && (
                    <>
                      <form
                        className="production-reel-form production-maintenance-update-form"
                        key={`${ticket.id}:${ticket.status}:${ticket.downtimeMinutes}`}
                        onSubmit={(event) => updateTicket(event, ticket)}
                      >
                        <label>
                          <span>Next status</span>
                          <select name="status" defaultValue={nextStatuses[0]}>
                            {nextStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                          </select>
                        </label>
                        <label><span>Downtime total (minutes)</span><input name="downtimeMinutes" type="number" min="0" max="1000000" defaultValue={String(ticket.downtimeMinutes)} required /></label>
                        <label><span>Resolution / cancellation reason</span><input name="resolution" maxLength={1000} defaultValue={ticket.resolution} /></label>
                        <button className="production-primary-button" type="submit">Update ticket</button>
                      </form>
                      <form className="production-reel-form production-maintenance-parts-form" onSubmit={(event) => issuePart(event, ticket)}>
                        <label>
                          <span>Issue spare part (non-paper inventory)</span>
                          <select name="materialId" required defaultValue="">
                            <option value="" disabled>Select material</option>
                            {orgMaterials.map((material) => (
                              <option key={material.id} value={material.id}>
                                {material.code} · {material.name} · on hand {material.onHand} {material.unit}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label><span>Quantity</span><input name="quantity" type="number" min="0.001" step="0.001" required /></label>
                        <button className="production-table-action" type="submit" disabled={!orgMaterials.length}>Issue part</button>
                      </form>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        ) : <p className="production-chart-empty">No maintenance tickets recorded.</p>}
      </section>
    </div>
  );
}

function ToolingManagementBoard({
  workspaces,
  tooling,
  customers,
  jobs,
  onSaved,
  preferredWorkspaceId,
}: {
  workspaces: ProductionDashboardWorkspace[];
  tooling: ProductionDashboardTooling[];
  customers: ProductionDashboardCustomer[];
  jobs: ProductionDashboardJob[];
  onSaved: () => void;
  preferredWorkspaceId: string;
}) {
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const [ownerType, setOwnerType] = useState<(typeof PRODUCTION_TOOLING_OWNERS)[number]>("COMPANY");
  const [status, setStatus] = useState("");
  const workspaceTooling = tooling.filter((tool) => tool.workspaceId === workspaceId);
  const workspaceJobs = jobs.filter((job) => job.workspaceId === workspaceId);

  const createTool = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/tooling`,
        {
          method: "POST",
          body: JSON.stringify({
            toolNo: String(data.get("toolNo") ?? ""),
            name: String(data.get("name") ?? ""),
            category: String(data.get("category") ?? ""),
            ownerType,
            customerId: ownerType === "CUSTOMER" ? String(data.get("customerId") ?? "") : "",
            storageLocation: String(data.get("storageLocation") ?? ""),
            wearNotes: String(data.get("wearNotes") ?? ""),
            notes: String(data.get("notes") ?? ""),
          }),
        },
      );
      form.reset();
      setOwnerType("COMPANY");
      notifyToast("Tooling record created.");
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not create tooling record.");
    }
  };

  const updateTool = async (event: FormEvent<HTMLFormElement>, tool: ProductionDashboardTooling) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/tooling/${encodeURIComponent(tool.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: String(data.get("status") ?? ""),
            storageLocation: String(data.get("storageLocation") ?? ""),
            wearNotes: String(data.get("wearNotes") ?? ""),
            notes: String(data.get("notes") ?? ""),
          }),
        },
      );
      notifyToast(`${tool.toolNo} updated.`);
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not update tooling record.");
    }
  };

  const recordToolEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const toolingId = String(data.get("toolingId") ?? "");
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/tooling/${encodeURIComponent(toolingId)}/events`,
        {
          method: "POST",
          body: JSON.stringify({
            eventType: String(data.get("eventType") ?? ""),
            description: String(data.get("description") ?? ""),
            jobId: String(data.get("jobId") ?? ""),
          }),
        },
      );
      form.reset();
      notifyToast("Tooling history recorded.");
      onSaved();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not record tooling history.");
    }
  };

  return (
    <div className="production-board-stack">
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">DIES · PLATES · CYLINDERS · ANILOX</span>
            <h2>Tooling register</h2>
          </div>
          {workspaces.length > 1 && (
            <label>
              <span className="sr-only">Production workspace</span>
              <select value={workspaceId} onChange={(event) => setWorkspaceId(event.target.value)}>
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <form className="production-reel-form production-tooling-entry-form" onSubmit={createTool}>
          <label><span>Tool number</span><input name="toolNo" required maxLength={60} /></label>
          <label><span>Name / description</span><input name="name" required maxLength={120} /></label>
          <label>
            <span>Tool type</span>
            <select name="category" defaultValue={PRODUCTION_TOOLING_CATEGORIES[0]}>
              {PRODUCTION_TOOLING_CATEGORIES.map((category) => (
                <option key={category} value={category}>{category.replaceAll("_", " ")}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Ownership</span>
            <select
              value={ownerType}
              onChange={(event) => {
                if (PRODUCTION_TOOLING_OWNERS.includes(event.target.value as typeof ownerType)) {
                  setOwnerType(event.target.value as typeof ownerType);
                }
              }}
            >
              {PRODUCTION_TOOLING_OWNERS.map((owner) => (
                <option key={owner} value={owner}>{owner === "COMPANY" ? "Company-owned" : "Customer-owned"}</option>
              ))}
            </select>
          </label>
          {ownerType === "CUSTOMER" && (
            <label>
              <span>Customer</span>
              <select name="customerId" required defaultValue="">
                <option value="" disabled>Select customer</option>
                {customers.filter((customer) => customer.active).map((customer) => (
                  <option key={customer.id} value={customer.id}>{customer.name}</option>
                ))}
              </select>
            </label>
          )}
          <label><span>Storage location</span><input name="storageLocation" maxLength={120} /></label>
          <label><span>Wear / condition notes</span><input name="wearNotes" maxLength={500} /></label>
          <label><span>Additional notes</span><input name="notes" maxLength={500} /></label>
          <button className="production-primary-button" disabled={!workspaceId} type="submit">Register tool</button>
        </form>
        <form className="production-reel-form production-tooling-event-form" onSubmit={recordToolEvent}>
          <label>
            <span>Tool history</span>
            <select name="toolingId" required defaultValue="">
              <option value="" disabled>Select tool</option>
              {workspaceTooling.map((tool) => (
                <option key={tool.id} value={tool.id}>{tool.toolNo} · {tool.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>History type</span>
            <select name="eventType" defaultValue="USAGE">
              {PRODUCTION_TOOLING_EVENT_TYPES.filter((type) => type !== "STATUS_CHANGE").map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Job (required for usage)</span>
            <select name="jobId" defaultValue="">
              <option value="">No job reference</option>
              {workspaceJobs.map((job) => (
                <option key={job.id} value={job.id}>{job.jobNo} · {job.jobName}</option>
              ))}
            </select>
          </label>
          <label><span>Work performed / details</span><input name="description" required maxLength={500} /></label>
          <button className="production-primary-button" disabled={!workspaceId} type="submit">Record history</button>
        </form>
        {status && <p className="production-status" role="status">{status}</p>}
      </section>
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">OWNERSHIP · CONDITION · USAGE HISTORY</span>
            <h2>Registered tooling</h2>
          </div>
          <span className="production-panel-total">{workspaceTooling.length} tools</span>
        </div>
        {workspaceTooling.length ? (
          <div className="production-tooling-grid">
            {workspaceTooling.map((tool) => (
              <article className="production-tooling-card" key={tool.id}>
                <div className="production-panel-heading">
                  <div>
                    <span className="production-panel-kicker">{tool.category.replaceAll("_", " ")}</span>
                    <h3>{tool.toolNo} · {tool.name}</h3>
                  </div>
                  <span className={`production-workflow-badge ${tool.status === "AVAILABLE" ? "is-complete" : ""}`}>
                    {tool.status}
                  </span>
                </div>
                <dl>
                  <div><dt>Owner</dt><dd>{tool.ownerType === "CUSTOMER" ? tool.customerName ?? "Customer" : "Company"}</dd></div>
                  <div><dt>Location</dt><dd>{tool.storageLocation || "Not recorded"}</dd></div>
                  <div><dt>Usage count</dt><dd>{tool.usageCount.toLocaleString("en-KE")}</dd></div>
                  <div><dt>Condition</dt><dd>{tool.wearNotes || "No wear notes"}</dd></div>
                </dl>
                <form className="production-reel-form" onSubmit={(event) => updateTool(event, tool)}>
                  <label>
                    <span>Status</span>
                    <select name="status" defaultValue={tool.status}>
                      {PRODUCTION_TOOLING_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                  <label><span>Location</span><input name="storageLocation" defaultValue={tool.storageLocation} maxLength={120} /></label>
                  <label><span>Wear notes</span><input name="wearNotes" defaultValue={tool.wearNotes} maxLength={500} /></label>
                  <label><span>Notes</span><input name="notes" defaultValue={tool.notes} maxLength={500} /></label>
                  <button className="production-table-action" type="submit">Save tool details</button>
                </form>
                <h4>Recent history</h4>
                {tool.events.length ? (
                  <ul className="production-tooling-events">
                    {tool.events.map((entry) => (
                      <li key={entry.id}>
                        <strong>{entry.eventType}</strong>
                        <span>{entry.description}</span>
                        <small>
                          {entry.jobNo ? `${entry.jobNo} · ` : ""}
                          {entry.createdByName} · {new Date(entry.createdAt).toLocaleString("en-KE")}
                        </small>
                      </li>
                    ))}
                  </ul>
                ) : <p className="production-chart-empty">No usage or maintenance history recorded.</p>}
              </article>
            ))}
          </div>
        ) : <p className="production-chart-empty">No tooling has been registered for this workspace.</p>}
      </section>
    </div>
  );
}

type ProductionReportValue = string | number | null;

function downloadProductionCsv(
  fileName: string,
  headers: string[],
  rows: ProductionReportValue[][],
) {
  const csv = `\uFEFF${[headers, ...rows].map((row) =>
    row.map((value) => {
      const text = String(value ?? "");
      const isNumericNegative = /^-\d+(\.\d+)?$/.test(text);
      const safeText = !isNumericNegative && /^[\s]*[=+\-@]/.test(text)
        ? `'${text}`
        : text;
      return `"${safeText.replaceAll('"', '""')}"`;
    }).join(","),
  ).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function downloadProductionPdf({
  fileName,
  title,
  description,
  note,
  dateRange,
  generatedAt,
  headers,
  rows,
}: {
  fileName: string;
  title: string;
  description: string;
  note: string;
  dateRange: string;
  generatedAt: string;
  headers: string[];
  rows: ProductionReportValue[][];
}) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const pdfDocument = await PDFDocument.create();
  pdfDocument.setTitle(title);
  pdfDocument.setAuthor("PackStudio");
  const regularFont = await pdfDocument.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDocument.embedFont(StandardFonts.HelveticaBold);
  const pageWidth = 842;
  const pageHeight = 595;
  const margin = 34;
  const tableWidth = pageWidth - margin * 2;
  const bottomMargin = 36;
  const lineHeight = 9;
  const fontSize = Math.max(
    4.5,
    Math.min(7.25, (tableWidth / Math.max(headers.length, 1)) * 0.17),
  );
  const ink = rgb(0.1, 0.18, 0.27);
  const muted = rgb(0.36, 0.43, 0.5);
  const rule = rgb(0.83, 0.87, 0.9);
  const accent = rgb(0.08, 0.39, 0.57);
  const rowTint = rgb(0.96, 0.97, 0.98);
  const safeText = (value: string) => value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[×]/g, "x")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7e\u00a0-\u00ff]/g, "?");
  const wrapText = (value: string, width: number) => {
    const words = safeText(value).split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const lines: string[] = [];
    let line = "";
    for (const originalWord of words) {
      let word = originalWord;
      while (regularFont.widthOfTextAtSize(word, fontSize) > width && word.length > 1) {
        let splitAt = word.length - 1;
        while (splitAt > 1 &&
          regularFont.widthOfTextAtSize(word.slice(0, splitAt), fontSize) > width) {
          splitAt -= 1;
        }
        if (line) {
          lines.push(line);
          line = "";
        }
        lines.push(word.slice(0, splitAt));
        word = word.slice(splitAt);
      }
      const candidate = line ? `${line} ${word}` : word;
      if (regularFont.widthOfTextAtSize(candidate, fontSize) <= width) {
        line = candidate;
      } else {
        if (line) lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  const columnGroups = [{ start: 0, end: headers.length }];
  const pages: Array<import("pdf-lib").PDFPage> = [];

  for (const group of columnGroups) {
    const groupHeaders = headers.slice(group.start, group.end);
    const columnWidth = tableWidth / groupHeaders.length;
    const wrappedHeaders = groupHeaders.map((header) =>
      wrapText(header, columnWidth - 6),
    );
    const headerRowHeight = Math.max(
      26,
      ...wrappedHeaders.map((lines) => lines.length * (fontSize + 1) + 8),
    );
    const drawPage = () => {
      const page = pdfDocument.addPage([pageWidth, pageHeight]);
      page.drawText(safeText(title), {
        x: margin,
        y: pageHeight - 39,
        font: boldFont,
        size: 15,
        color: ink,
      });
      page.drawText(safeText(description), {
        x: margin,
        y: pageHeight - 57,
        font: regularFont,
        size: 8,
        color: muted,
        maxWidth: tableWidth,
      });
      page.drawText(
        safeText(`Date range: ${dateRange}  |  Generated: ${generatedAt}`),
        {
          x: margin,
          y: pageHeight - 73,
          font: regularFont,
          size: 7.5,
          color: muted,
          maxWidth: tableWidth,
        },
      );
      page.drawText(safeText(note), {
        x: margin,
        y: pageHeight - 87,
        font: regularFont,
        size: 7.5,
        color: muted,
        maxWidth: tableWidth,
      });
      page.drawText(
        safeText(`All ${headers.length} report columns`),
        {
          x: margin,
          y: pageHeight - 105,
          font: boldFont,
          size: 8,
          color: accent,
        },
      );
      const tableTop = pageHeight - 115;
      page.drawRectangle({
        x: margin,
        y: tableTop - headerRowHeight,
        width: tableWidth,
        height: headerRowHeight,
        color: accent,
      });
      wrappedHeaders.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => {
          page.drawText(line, {
            x: margin + index * columnWidth + 3,
            y: tableTop - 10 - lineIndex * (fontSize + 1),
            font: boldFont,
            size: fontSize,
            color: rgb(1, 1, 1),
          });
        });
      });
      pages.push(page);
      return { page, cursorY: tableTop - headerRowHeight };
    };

    let current = drawPage();
    if (!rows.length) {
      current.page.drawText("No records match the selected report scope.", {
        x: margin + 8,
        y: current.cursorY - 18,
        font: regularFont,
        size: 9,
        color: muted,
      });
      continue;
    }

    rows.forEach((row, rowIndex) => {
      const cellLines = groupHeaders.map((_, columnIndex) =>
        wrapText(String(row[group.start + columnIndex] ?? ""), columnWidth - 6),
      );
      let lineOffset = 0;
      while (cellLines.some((lines) => lineOffset < lines.length)) {
        let availableHeight = current.cursorY - bottomMargin;
        if (availableHeight < lineHeight + 10) {
          current = drawPage();
          availableHeight = current.cursorY - bottomMargin;
        }
        const maxLines = Math.max(1, Math.floor((availableHeight - 8) / lineHeight));
        const visibleLines = cellLines.map((lines) =>
          lines.slice(lineOffset, lineOffset + maxLines),
        );
        const rowLineCount = Math.max(1, ...visibleLines.map((lines) => lines.length));
        const rowHeight = rowLineCount * lineHeight + 8;
        const rowTop = current.cursorY;
        current.page.drawRectangle({
          x: margin,
          y: rowTop - rowHeight,
          width: tableWidth,
          height: rowHeight,
          color: rowIndex % 2 === 0 ? rgb(1, 1, 1) : rowTint,
          borderColor: rule,
          borderWidth: 0.35,
        });
        visibleLines.forEach((lines, columnIndex) => {
          lines.forEach((line, lineIndex) => {
            current.page.drawText(line, {
              x: margin + columnIndex * columnWidth + 3,
              y: rowTop - 12 - lineIndex * lineHeight,
              font: regularFont,
              size: fontSize,
              color: ink,
            });
          });
        });
        current.cursorY -= rowHeight;
        lineOffset += maxLines;
      }
    });
  }

  pages.forEach((page, index) => {
    const label = `Page ${index + 1} of ${pages.length}`;
    page.drawText(label, {
      x: pageWidth - margin - regularFont.widthOfTextAtSize(label, 7.5),
      y: 18,
      font: regularFont,
      size: 7.5,
      color: muted,
    });
  });
  const pdfBytes = await pdfDocument.save();
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function ProductionReportsBoard({
  reportId,
  workspaces,
  selectedWorkspaceId,
  jobs,
  schedules,
  qualityInspections,
  nonconformances,
  materials,
  stockMovements,
  purchaseOrders,
  paperReels,
  reelMovements,
  dispatches,
  invoices,
  quotes,
  maintenanceTickets,
}: Pick<Props,
  | "workspaces"
  | "jobs"
  | "schedules"
  | "qualityInspections"
  | "nonconformances"
  | "materials"
  | "stockMovements"
  | "purchaseOrders"
  | "paperReels"
  | "reelMovements"
  | "dispatches"
  | "invoices"
  | "quotes"
  | "maintenanceTickets"
> & {
  reportId: ProductionReportView;
  selectedWorkspaceId: string;
}) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [isPdfDownloading, setIsPdfDownloading] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const allowedWorkspaceIds = new Set(workspaces.map((workspace) => workspace.id));
  const workspaceId = workspaces.some((workspace) => workspace.id === selectedWorkspaceId)
    ? selectedWorkspaceId
    : "all";
  const isWorkspaceSelected = (recordWorkspaceId: string) =>
    allowedWorkspaceIds.has(recordWorkspaceId) &&
    (workspaceId === "all" || recordWorkspaceId === workspaceId);
  const isDateSelected = (value: string | null | undefined) => {
    if (!dateFrom && !dateTo) return true;
    if (!value) return false;
    const date = value.slice(0, 10);
    return (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo);
  };
  const isInScope = (recordWorkspaceId: string, date: string | null | undefined) =>
    isWorkspaceSelected(recordWorkspaceId) && isDateSelected(date);
  const reportDate = dateKey(new Date());
  const scopedJobs = jobs.filter((job) =>
    isInScope(job.workspaceId, job.deliveryDate),
  );
  const scopedSchedules = schedules.filter((schedule) =>
    isInScope(schedule.workspaceId, schedule.scheduledStartAt),
  );
  const scopedInspections = qualityInspections.filter((inspection) =>
    isInScope(inspection.workspaceId, inspection.inspectedAt),
  );
  const scopedNonconformances = nonconformances.filter((record) =>
    isInScope(record.workspaceId, record.createdAt),
  );
  const scopedInvoices = invoices.filter((invoice) =>
    isInScope(invoice.workspaceId, invoice.issuedAt),
  );
  const scopedQuotes = quotes.filter((quote) =>
    isInScope(quote.workspaceId, quote.createdAt),
  );
  const scopedTickets = maintenanceTickets.filter((ticket) =>
    isInScope(ticket.workspaceId, ticket.openedAt),
  );
  const scopedStockMovements = stockMovements.filter((movement) =>
    isInScope(movement.workspaceId, movement.createdAt),
  );
  const scopedPurchaseOrders = purchaseOrders.filter((order) =>
    isInScope(order.workspaceId, order.createdAt),
  );
  const scopedDispatches = dispatches.filter((dispatch) =>
    isInScope(dispatch.workspaceId, dispatch.dispatchedAt),
  );
  const scopedReels = paperReels.filter((reel) =>
    isInScope(reel.workspaceId, reel.receivedAt),
  );
  const scopedReelMovements = reelMovements.filter((movement) =>
    isInScope(movement.workspaceId, movement.createdAt),
  );
  const today = new Date(`${reportDate}T00:00:00`).getTime();
  const invoiceAging = (invoice: ProductionDashboardInvoice) => {
    const rawBalance = Number(invoice.totalAmount) + Number(invoice.amountDebited) -
      Number(invoice.amountPaid) - Number(invoice.amountCredited);
    const daysOverdue = Math.max(
      0,
      Math.floor((today - new Date(`${invoice.dueAt.slice(0, 10)}T00:00:00`).getTime()) / 86_400_000),
    );
    const bucket = rawBalance <= 0
      ? "Settled / customer credit"
      : daysOverdue === 0
        ? "Current"
        : daysOverdue <= 30
          ? "1–30 days"
          : daysOverdue <= 60
            ? "31–60 days"
            : daysOverdue <= 90
              ? "61–90 days"
              : "Over 90 days";
    return { rawBalance, daysOverdue, bucket };
  };

  const reports = [
    {
      id: "report-orders",
      category: "Orders",
      title: "Order register",
      description: "Booked orders, customer, carton specification, delivery target, priority, and workflow status.",
      fileName: "order-register",
      headers: ["Order no.", "Customer", "Product", "Carton type", "Size", "Quantity", "Priority", "Workflow stage", "Delivery date"],
      rows: scopedJobs.map((job) => [
        job.jobNo,
        job.customer,
        job.jobName,
        job.cartonSpec,
        job.size,
        job.orderQty ?? "",
        job.priority,
        job.workflowStage,
        job.deliveryDate,
      ]),
      note: "Date range uses delivery date.",
    },
    {
      id: "report-production",
      category: "Production",
      title: "Production plan vs actual",
      description: "Scheduled machine work, planned quantity, actual good/rejected output, balance, and attainment.",
      fileName: "production-plan-vs-actual",
      headers: ["Job no.", "Job", "Operation", "Work center", "Machine", "Schedule status", "Start", "End", "Planned qty", "Good qty", "Rejected qty", "Remaining qty", "Attainment %", "Run count", "Active pause"],
      rows: scopedSchedules.map((schedule) => [
        schedule.jobNo,
        schedule.jobName,
        schedule.operation,
        schedule.workCenter,
        schedule.machineLabel,
        schedule.status.replaceAll("_", " "),
        schedule.scheduledStartAt,
        schedule.scheduledEndAt,
        schedule.plannedQty,
        schedule.actualGoodQty,
        schedule.actualRejectedQty,
        Math.max(0, schedule.plannedQty - schedule.actualGoodQty - schedule.actualRejectedQty),
        schedule.plannedQty
          ? `${((schedule.actualGoodQty / schedule.plannedQty) * 100).toFixed(1)}%`
          : "0.0%",
        schedule.runCount,
        schedule.activePause
          ? `${schedule.activePause.reason}: ${schedule.activePause.details}`
          : "",
      ]),
      note: "Date range uses scheduled start.",
    },
    {
      id: "report-quality",
      category: "Quality",
      title: "Inspections & nonconformances",
      description: "Inspection outcomes, samples, rejects, NCR severity, root cause, and corrective action.",
      fileName: "quality-and-nonconformance",
      headers: ["Record type", "Reference", "Job no.", "Job", "Operation / inspection type", "Date", "Result / status", "Severity", "Sample qty", "Rejected / affected qty", "Description / checks / notes", "Inspector / opened by", "Root cause", "Corrective action / disposition"],
      rows: [
        ...scopedInspections.map((inspection) => [
          "Inspection",
          inspection.inspectionNo,
          inspection.jobNo,
          inspection.jobName,
          `${inspection.operation ?? ""} ${inspection.inspectionType}`.trim(),
          inspection.inspectedAt,
          inspection.result,
          "",
          inspection.sampleQty,
          inspection.rejectedQty,
          [inspection.notes, JSON.stringify(inspection.checks)].filter(Boolean).join(" | "),
          inspection.inspectorName,
          "",
          "",
        ]),
        ...scopedNonconformances.map((record) => [
          "Nonconformance",
          record.ncrNo,
          record.jobNo,
          record.jobName,
          "",
          record.createdAt,
          record.status.replaceAll("_", " "),
          record.severity,
          "",
          record.affectedQty,
          record.description,
          record.createdByName,
          record.rootCause,
          [record.correctiveAction, record.disposition, record.resolutionNotes].filter(Boolean).join(" | "),
        ]),
      ],
      note: "Date range uses inspection or NCR creation date.",
    },
    {
      id: "report-material-stock",
      category: "Inventory",
      title: "Material stock snapshot",
      description: "Current on-hand quantity and reorder threshold for every registered material.",
      fileName: "material-stock-snapshot",
      headers: ["Material code", "Material", "Category", "Unit", "On hand", "Reorder point", "Reorder status", "Active"],
      rows: materials.filter((material) => isWorkspaceSelected(material.workspaceId)).map((material) => {
        const isLow = Number(material.reorderPoint) > 0 &&
          Number(material.onHand) <= Number(material.reorderPoint);
        return [
          material.code,
          material.name,
          material.category,
          material.unit,
          material.onHand,
          material.reorderPoint,
          isLow ? "Reorder" : "In range",
          material.active ? "Yes" : "No",
        ];
      }),
      note: `Snapshot as of ${reportDate}; not limited by date range.`,
    },
    {
      id: "report-material-movements",
      category: "Inventory",
      title: "Material movement ledger",
      description: "Receipts, issues, adjustments, and job references for the selected period.",
      fileName: "material-movement-ledger",
      headers: ["Date", "Movement type", "Material code", "Material", "Quantity", "Unit", "Reference", "Job no.", "Notes"],
      rows: scopedStockMovements.map((movement) => [
        movement.createdAt,
        movement.type.replaceAll("_", " "),
        movement.material.code,
        movement.material.name,
        movement.quantity,
        movement.material.unit,
        movement.reference ?? "",
        movement.jobNo,
        movement.notes,
      ]),
      note: "Date range uses movement date.",
    },
    {
      id: "report-purchase-orders",
      category: "Purchasing",
      title: "Purchase order commitments",
      description: "Supplier orders with ordered, received, and outstanding quantities by material line.",
      fileName: "purchase-order-commitments",
      headers: ["Purchase order", "Status", "Supplier code", "Supplier", "Created", "Expected delivery", "Material code", "Material", "Ordered qty", "Received qty", "Outstanding qty", "Delivery terms", "Notes"],
      rows: scopedPurchaseOrders.flatMap((order) =>
        (order.lines.length ? order.lines : [null]).map((line) => [
          order.orderNo,
          order.status.replaceAll("_", " "),
          order.supplier.code,
          order.supplier.name,
          order.createdAt,
          order.expectedAt ?? "",
          line?.material.code ?? "",
          line?.material.name ?? "",
          line?.orderedQty ?? "",
          line?.receivedQty ?? "",
          line
            ? Math.max(0, Number(line.orderedQty) - Number(line.receivedQty)).toFixed(2)
            : "",
          order.deliveryTerms,
          order.notes,
        ]),
      ),
      note: "Date range uses purchase order creation date.",
    },
    {
      id: "report-dispatch",
      category: "Delivery",
      title: "Dispatch & warehouse register",
      description: "Dispatch status, delivery notes, customer, pallets, quantities, route, driver, and receipt.",
      fileName: "dispatch-and-warehouse-register",
      headers: ["Dispatch no.", "Delivery note", "Status", "Job no.", "Job", "Customer", "Dispatched", "Delivered", "Vehicle", "Driver", "Route", "Pallets / quantities", "Total units", "Received by", "Delivery notes"],
      rows: scopedDispatches.map((dispatch) => [
        dispatch.dispatchNo,
        dispatch.deliveryNoteNo,
        dispatch.status,
        dispatch.jobNo,
        dispatch.jobName,
        dispatch.customer,
        dispatch.dispatchedAt,
        dispatch.deliveredAt ?? "",
        dispatch.vehicleRegistration,
        dispatch.driverName,
        dispatch.route,
        dispatch.lines.map((line) => `${line.palletNo}: ${line.quantity} @ ${line.location}`).join(" | "),
        dispatch.lines.reduce((total, line) => total + line.quantity, 0),
        dispatch.receivedBy,
        [dispatch.notes, dispatch.deliveryNotes].filter(Boolean).join(" | "),
      ]),
      note: "Date range uses dispatch date.",
    },
    {
      id: "report-receivables",
      category: "Finance",
      title: "Customer receivables & aging",
      description: "Invoice totals, VAT, payments, credits, debits, balance due, adjustment history, and aging bucket.",
      fileName: "customer-receivables-aging",
      headers: ["Invoice no.", "Customer", "Job no.", "Customer PO", "Currency", "Status", "Issued", "Due", "Subtotal", "VAT", "Invoice total", "Debits", "Payments", "Credits", "Balance due", "Customer credit / refund due", "Days overdue", "Aging bucket", "Payments detail", "Credit notes detail", "Debit notes detail"],
      rows: scopedInvoices.map((invoice) => {
        const { rawBalance, daysOverdue, bucket } = invoiceAging(invoice);
        return [
          invoice.invoiceNo,
          invoice.customerName,
          invoice.jobNo,
          invoice.customerPO,
          invoice.currency,
          invoice.status.replaceAll("_", " "),
          invoice.issuedAt,
          invoice.dueAt,
          invoice.subtotalAmount,
          invoice.vatAmount,
          invoice.totalAmount,
          invoice.amountDebited,
          invoice.amountPaid,
          invoice.amountCredited,
          Math.max(0, rawBalance).toFixed(2),
          Math.max(0, -rawBalance).toFixed(2),
          rawBalance > 0 ? daysOverdue : "",
          bucket,
          invoice.payments.map((payment) =>
            `${payment.paymentNo} ${payment.method} ${payment.amount} ${payment.paidAt}${payment.reference ? ` ref:${payment.reference}` : ""}`,
          ).join(" | "),
          invoice.creditNotes.map((note) =>
            `${note.creditNoteNo} ${note.amount} ${note.reason} (${note.issuedAt})`,
          ).join(" | "),
          invoice.debitNotes.map((note) =>
            `${note.debitNoteNo} ${note.amount} ${note.reason} (${note.issuedAt})`,
          ).join(" | "),
        ];
      }),
      note: `Aging calculated as of ${reportDate}; date range uses invoice issue date.`,
    },
    {
      id: "report-quotes",
      category: "Commercial",
      title: "Quote pipeline",
      description: "Quote status, validity, customer, value, approval/conversion dates, and quoted line items.",
      fileName: "quote-pipeline",
      headers: ["Quote no.", "Version", "Customer", "Status", "Currency", "Created", "Valid until", "Submitted", "Approved", "Converted", "Total cost", "Total price", "Inquiry reference", "Line items", "Rejection reason", "Notes"],
      rows: scopedQuotes.map((quote) => [
        quote.quoteNo,
        quote.version,
        quote.customer.name,
        quote.status.replaceAll("_", " "),
        quote.currency,
        quote.createdAt,
        quote.validUntil,
        quote.submittedAt ?? "",
        quote.approvedAt ?? "",
        quote.convertedAt ?? "",
        quote.totalCost,
        quote.totalPrice,
        quote.inquiryReference,
        quote.lines.map((line) => `${line.itemCode} ${line.itemName} × ${line.quantity} @ ${line.unitPrice}`).join(" | "),
        quote.rejectionReason,
        quote.notes,
      ]),
      note: "Date range uses quote creation date.",
    },
    {
      id: "report-maintenance",
      category: "Assets",
      title: "Maintenance & downtime",
      description: "Breakdown and maintenance tickets, machine, priority, status, downtime, resolution, and parts used.",
      fileName: "maintenance-and-downtime",
      headers: ["Ticket no.", "Type", "Priority", "Status", "Machine no.", "Machine", "Job no.", "Operation", "Opened", "Closed", "Downtime minutes", "Description", "Resolution", "Parts issued"],
      rows: scopedTickets.map((ticket) => [
        ticket.ticketNo,
        ticket.ticketType.replaceAll("_", " "),
        ticket.priority,
        ticket.status.replaceAll("_", " "),
        ticket.machineNo,
        ticket.machineName,
        ticket.jobNo,
        ticket.operation,
        ticket.openedAt,
        ticket.closedAt ?? "",
        ticket.downtimeMinutes,
        ticket.description,
        ticket.resolution,
        ticket.parts.map((part) =>
          `${part.material.code} ${part.material.name} ${part.quantity} ${part.material.unit}`,
        ).join(" | "),
      ]),
      note: "Date range uses ticket open date.",
    },
    {
      id: "report-paper-reels",
      category: "Inventory",
      title: "Paper reel stock",
      description: "Reel identity, paper grade, supplier/batch, received and available weights, and location.",
      fileName: "paper-reel-stock",
      headers: ["Reel no.", "Barcode", "Material code", "Material", "Supplier", "Purchase order", "Batch", "Width mm", "GSM", "Received kg", "Available kg", "Status", "Location", "Received"],
      rows: scopedReels.map((reel) => [
        reel.reelNo,
        reel.barcode,
        reel.material.code,
        reel.material.name,
        reel.supplier?.name ?? "",
        reel.purchaseOrderNo ?? "",
        reel.batchNo,
        reel.widthMm,
        reel.gsm,
        reel.receivedWeightKg,
        reel.availableWeightKg,
        reel.status,
        reel.storageLocation,
        reel.receivedAt,
      ]),
      note: "Date range uses reel receipt date.",
    },
    {
      id: "report-reel-movements",
      category: "Inventory",
      title: "Paper reel movement ledger",
      description: "Reel issues, returns, remnants, and job-level weight movements.",
      fileName: "paper-reel-movement-ledger",
      headers: ["Date", "Reel no.", "Related reel", "Movement type", "Weight delta kg", "Job no.", "Job", "Created by", "Notes"],
      rows: scopedReelMovements.map((movement) => [
        movement.createdAt,
        movement.reelNo,
        movement.relatedReelNo ?? "",
        movement.type.replaceAll("_", " "),
        movement.deltaKg,
        movement.jobNo,
        movement.jobName,
        movement.createdByName,
        movement.notes,
      ]),
      note: "Date range uses movement date.",
    },
  ];
  const report = reports.find((item) => item.id === reportId);
  const handleDownloadPdf = async () => {
    if (!report) {
      setPdfError("The selected report could not be loaded.");
      return;
    }
    setIsPdfDownloading(true);
    setPdfError("");
    const dateRange = dateFrom && dateTo
      ? `${dateFrom} to ${dateTo}`
      : dateFrom
        ? `From ${dateFrom}`
        : dateTo
          ? `Through ${dateTo}`
          : "All dates";
    try {
      await downloadProductionPdf({
        fileName: `${report.fileName}-${reportDate}.pdf`,
        title: report.title,
        description: report.description,
        note: report.note,
        dateRange,
        generatedAt: reportDate,
        headers: report.headers,
        rows: report.rows,
      });
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : "PDF export failed.");
    } finally {
      setIsPdfDownloading(false);
    }
  };

  return (
    <div className="production-reports-page">
      <section className="production-panel production-report-toolbar">
        <div>
          <span className="production-panel-kicker">REPORT FILTERS</span>
          <strong>Date-based scope</strong>
          <p>Choose an optional date range. Each report uses its relevant event date.</p>
        </div>
        <div className="production-report-date-filters">
          <label className="production-order-booking-field">
            <span>From date</span>
            <input
              aria-label="Reports from date"
              max={dateTo || undefined}
              onChange={(event) => setDateFrom(event.currentTarget.value)}
              type="date"
              value={dateFrom}
            />
          </label>
          <label className="production-order-booking-field">
            <span>To date</span>
            <input
              aria-label="Reports to date"
              min={dateFrom || undefined}
              onChange={(event) => setDateTo(event.currentTarget.value)}
              type="date"
              value={dateTo}
            />
          </label>
          {(dateFrom || dateTo) && (
            <button
              className="production-table-action"
              onClick={() => {
                setDateFrom("");
                setDateTo("");
              }}
              type="button"
            >
              Clear dates
            </button>
          )}
        </div>
      </section>
      {report ? (
        <section className="production-panel production-report-detail">
          <div className="production-report-detail-heading">
            <div>
              <span className="production-panel-kicker">{report.category}</span>
              <h2>{report.title}</h2>
              <p>{report.description}</p>
              <small>{report.note}</small>
            </div>
            <div className="production-report-detail-actions">
              <strong>{report.rows.length.toLocaleString("en-KE")} records</strong>
              <div className="production-report-download-actions">
                <button
                  className="production-primary-button"
                  disabled={!report.rows.length}
                  onClick={() => downloadProductionCsv(
                    `${report.fileName}-${reportDate}.csv`,
                    report.headers,
                    report.rows,
                  )}
                  type="button"
                >
                  Download CSV
                </button>
                <button
                  className="production-table-action"
                  aria-busy={isPdfDownloading}
                  disabled={!report.rows.length || isPdfDownloading}
                  onClick={handleDownloadPdf}
                  type="button"
                >
                  {isPdfDownloading ? "Preparing PDF..." : "Download PDF"}
                </button>
              </div>
            </div>
          </div>
          {pdfError && <p className="production-report-error" role="alert">{pdfError}</p>}
          {report.rows.length ? (
            <div className="production-report-table-wrap">
              <table className="production-data-table">
                <thead>
                  <tr>
                    {report.headers.map((header) => <th key={header}>{header}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((row, rowIndex) => (
                    <tr key={`${report.fileName}-${rowIndex}`}>
                      {row.map((value, columnIndex) => (
                        <td key={`${report.fileName}-${rowIndex}-${columnIndex}`}>
                          {value == null ? "" : String(value)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="production-report-empty">No records match the selected workspace and date range.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}

function ProductionInvoiceBoard({
  workspaces,
  dispatches,
  invoices,
  preferredWorkspaceId,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  dispatches: ProductionDashboardDispatch[];
  invoices: ProductionDashboardInvoice[];
  preferredWorkspaceId: string;
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(preferredWorkspaceId);
  const [selectedDispatchId, setSelectedDispatchId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [manualUnitPrice, setManualUnitPrice] = useState("");
  const [manualCurrency, setManualCurrency] = useState<(typeof PRODUCTION_INVOICE_CURRENCIES)[number]>("KES");
  const [customerFilter, setCustomerFilter] = useState("all");
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState("all");
  const [invoiceDateFrom, setInvoiceDateFrom] = useState("");
  const [invoiceDateTo, setInvoiceDateTo] = useState("");
  const [editor, setEditor] = useState<{ invoiceId: string; mode: "payment" | "credit" } | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    amount: "",
    method: "BANK_TRANSFER" as (typeof PRODUCTION_PAYMENT_METHODS)[number],
    reference: "",
    notes: "",
    paidAt: dateKey(new Date()),
  });
  const [creditForm, setCreditForm] = useState({
    type: "MANUAL" as "MANUAL" | "PRICE_DIFFERENCE",
    amount: "",
    revisedUnitPrice: "",
    reason: "",
    notes: "",
  });
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const invoiceDialogRef = useRef<HTMLDialogElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);

  const workspaceDispatches = dispatches.filter(
    (dispatch) => dispatch.workspaceId === workspaceId,
  );
  const workspaceInvoices = invoices.filter(
    (invoice) => invoice.workspaceId === workspaceId,
  );
  const invoicedDispatchIds = new Set(workspaceInvoices.map((invoice) => invoice.dispatchId));
  const deliveredDispatches = workspaceDispatches.filter(
    (dispatch) => dispatch.status === "DELIVERED" && !invoicedDispatchIds.has(dispatch.id),
  );
  const selectedDispatch = deliveredDispatches.find(
    (dispatch) => dispatch.id === selectedDispatchId,
  );
  const customers = Array.from(new Set(workspaceInvoices.map((invoice) => invoice.customerName)))
    .sort((left, right) => left.localeCompare(right));
  const statementInvoices = workspaceInvoices
    .filter((invoice) => customerFilter === "all" || invoice.customerName === customerFilter)
    .sort((left, right) => right.issuedAt.localeCompare(left.issuedAt));
  const invoiceQuery = invoiceSearch.trim().toLowerCase();
  const filteredInvoices = statementInvoices.filter((invoice) => {
    if (invoiceStatusFilter !== "all" && invoice.status !== invoiceStatusFilter) return false;
    const issuedDate = invoice.issuedAt.slice(0, 10);
    if (invoiceDateFrom && issuedDate < invoiceDateFrom) return false;
    if (invoiceDateTo && issuedDate > invoiceDateTo) return false;
    if (!invoiceQuery) return true;
    return [
      invoice.invoiceNo,
      invoice.customerName,
      invoice.jobNo,
      invoice.jobName,
      invoice.customerPO,
      invoice.deliveryNoteNo,
    ].some((value) => value.toLowerCase().includes(invoiceQuery));
  });
  const selectedInvoice = workspaceInvoices.find((invoice) => invoice.id === selectedInvoiceId);
  const selectedWorkspace = selectedInvoice
    ? workspaces.find((workspace) => workspace.id === selectedInvoice.workspaceId)
    : undefined;
  const selectedInvoiceVatRate = selectedInvoice
    ? Number(selectedInvoice.vatRate).toLocaleString("en-KE", { maximumFractionDigits: 2 })
    : "";
  const selectedInvoiceBalance = selectedInvoice
    ? Number(selectedInvoice.totalAmount) + Number(selectedInvoice.amountDebited) -
      Number(selectedInvoice.amountPaid) - Number(selectedInvoice.amountCredited)
    : 0;
  const selectedInvoiceCustomerCredit = Math.max(0, -selectedInvoiceBalance);

  useEffect(() => {
    const dialog = invoiceDialogRef.current;
    if (!dialog) return;
    if (selectedInvoice && !dialog.open) dialog.showModal();
    if (!selectedInvoice && dialog.open) dialog.close();
  }, [selectedInvoice]);

  const changeWorkspace = (nextWorkspaceId: string) => {
    setWorkspaceId(nextWorkspaceId);
    setSelectedDispatchId("");
    setDueDate("");
    setManualUnitPrice("");
    setCustomerFilter("all");
    setInvoiceSearch("");
    setInvoiceStatusFilter("all");
    setInvoiceDateFrom("");
    setInvoiceDateTo("");
    setEditor(null);
    setSelectedInvoiceId("");
    setStatus("");
    setHasError(false);
  };

  const changeDispatch = (dispatchId: string) => {
    const dispatch = deliveredDispatches.find((candidate) => candidate.id === dispatchId);
    setSelectedDispatchId(dispatchId);
    setManualUnitPrice(dispatch?.quotedUnitPrice ?? "");
    setManualCurrency(
      dispatch?.quoteCurrency && isProductionInvoiceCurrency(dispatch.quoteCurrency)
        ? dispatch.quoteCurrency
        : "KES",
    );
  };

  const createInvoice = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDispatch) return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/invoices`,
        {
          method: "POST",
          body: JSON.stringify({
            dispatchId: selectedDispatch.id,
            dueDate,
            currency: selectedDispatch.quoteCurrency ?? manualCurrency,
            unitPrice: selectedDispatch.quotedUnitPrice ?? manualUnitPrice,
          }),
        },
      );
      const invoice = isRecord(result.invoice) ? result.invoice : null;
      notifyToast(
        typeof invoice?.invoiceNo === "string"
          ? `Invoice ${invoice.invoiceNo} issued.`
          : "Invoice issued.",
      );
      setSelectedDispatchId("");
      setDueDate("");
      setManualUnitPrice("");
      onSaved();
    } catch (error) {
      setStatus(`Could not issue invoice: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const openEditor = (invoice: ProductionDashboardInvoice, mode: "payment" | "credit") => {
    setEditor({ invoiceId: invoice.id, mode });
    setPaymentForm({
      amount: "",
      method: "BANK_TRANSFER",
      reference: "",
      notes: "",
      paidAt: dateKey(new Date()),
    });
    setCreditForm({
      type: "MANUAL",
      amount: "",
      revisedUnitPrice: "",
      reason: "",
      notes: "",
    });
    setStatus("");
    setHasError(false);
  };

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || editor.mode !== "payment") return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/invoices/${encodeURIComponent(editor.invoiceId)}/payments`,
        { method: "POST", body: JSON.stringify(paymentForm) },
      );
      notifyToast("Payment recorded against the invoice.");
      setEditor(null);
      onSaved();
    } catch (error) {
      setStatus(`Could not record payment: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const submitCreditNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editor || editor.mode !== "credit") return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const body = creditForm.type === "PRICE_DIFFERENCE"
        ? {
            type: creditForm.type,
            revisedUnitPrice: creditForm.revisedUnitPrice,
            reason: creditForm.reason,
            notes: creditForm.notes,
          }
        : {
            type: creditForm.type,
            amount: creditForm.amount,
            reason: creditForm.reason,
            notes: creditForm.notes,
          };
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/invoices/${encodeURIComponent(editor.invoiceId)}/credit-notes`,
        { method: "POST", body: JSON.stringify(body) },
      );
      notifyToast(
        creditForm.type === "PRICE_DIFFERENCE"
          ? "Price difference credit note issued; any excess is customer credit/refund due."
          : "Credit note issued and applied to the invoice balance.",
      );
      setEditor(null);
      onSaved();
    } catch (error) {
      setStatus(`Could not issue credit note: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const printInvoice = () => {
    document.body.dataset.printTarget = "invoice";
    window.print();
  };

  const customerBalances = Array.from(new Set(statementInvoices.map((invoice) => invoice.currency)))
    .sort()
    .map((currency) => {
      const invoicesInCurrency = statementInvoices.filter((invoice) => invoice.currency === currency);
      const bucketAmount = (predicate: (daysOverdue: number) => boolean) =>
        invoicesInCurrency.reduce((total, invoice) => {
          const balance = Number(invoice.totalAmount) +
            Number(invoice.amountDebited) -
            Number(invoice.amountPaid) -
            Number(invoice.amountCredited);
          if (balance <= 0) return total;
          const daysOverdue = Math.max(
            0,
            Math.floor((Date.now() - new Date(`${invoice.dueAt.slice(0, 10)}T00:00:00`).getTime()) / 86_400_000),
          );
          return predicate(daysOverdue) ? total + balance : total;
        }, 0);
      return {
        currency,
        current: bucketAmount((days) => days === 0),
        days1To30: bucketAmount((days) => days >= 1 && days <= 30),
        days31To60: bucketAmount((days) => days >= 31 && days <= 60),
        days61To90: bucketAmount((days) => days >= 61 && days <= 90),
        daysOver90: bucketAmount((days) => days > 90),
      };
    });

  const downloadAgingReport = () => {
    const asOf = new Date();
    asOf.setHours(0, 0, 0, 0);
    const asOfDate = dateKey(asOf);
    const reportInvoices = statementInvoices.map((invoice) => {
      const rawBalance = Number(invoice.totalAmount) + Number(invoice.amountDebited) -
        Number(invoice.amountPaid) - Number(invoice.amountCredited);
      const balance = Math.max(0, rawBalance);
      const customerCredit = Math.max(0, -rawBalance);
      const daysOverdue = Math.max(
        0,
        Math.floor((asOf.getTime() -
          new Date(`${invoice.dueAt.slice(0, 10)}T00:00:00`).getTime()) / 86_400_000),
      );
      return {
        invoice,
        balance,
        customerCredit,
        daysOverdue,
        current: daysOverdue === 0 ? balance : 0,
        days1To30: daysOverdue >= 1 && daysOverdue <= 30 ? balance : 0,
        days31To60: daysOverdue >= 31 && daysOverdue <= 60 ? balance : 0,
        days61To90: daysOverdue >= 61 && daysOverdue <= 90 ? balance : 0,
        daysOver90: daysOverdue > 90 ? balance : 0,
      };
    });
    const groupedInvoices = new Map<string, typeof reportInvoices>();
    for (const entry of reportInvoices) {
      const key = `${entry.invoice.customerName}\u0000${entry.invoice.currency}`;
      const group = groupedInvoices.get(key) ?? [];
      group.push(entry);
      groupedInvoices.set(key, group);
    }

    const reportRows: Array<Array<string | number>> = [[
      "As of",
      "Record type",
      "Customer",
      "Currency",
      "Invoice number",
      "Job number",
      "Customer PO",
      "Status",
      "Issued date",
      "Due date",
      "Invoice total",
      "Debit notes",
      "Payments received",
      "Credit notes",
      "Balance due",
      "Customer credit / refund due",
      "Days overdue",
      "Current",
      "1–30 days",
      "31–60 days",
      "61–90 days",
      "Over 90 days",
    ]];
    const pushCsvRow = (values: Array<string | number>) => reportRows.push(values);
    for (const group of Array.from(groupedInvoices.values()).sort((left, right) =>
      left[0].invoice.customerName.localeCompare(right[0].invoice.customerName) ||
      left[0].invoice.currency.localeCompare(right[0].invoice.currency),
    )) {
      const first = group[0];
      pushCsvRow([
        asOfDate,
        "Customer summary",
        first.invoice.customerName,
        first.invoice.currency,
        "",
        "",
        "",
        "",
        "",
        "",
        group.reduce((total, entry) => total + Number(entry.invoice.totalAmount), 0).toFixed(2),
        group.reduce((total, entry) => total + Number(entry.invoice.amountDebited), 0).toFixed(2),
        group.reduce((total, entry) => total + Number(entry.invoice.amountPaid), 0).toFixed(2),
        group.reduce((total, entry) => total + Number(entry.invoice.amountCredited), 0).toFixed(2),
        group.reduce((total, entry) => total + entry.balance, 0).toFixed(2),
        group.reduce((total, entry) => total + entry.customerCredit, 0).toFixed(2),
        "",
        group.reduce((total, entry) => total + entry.current, 0).toFixed(2),
        group.reduce((total, entry) => total + entry.days1To30, 0).toFixed(2),
        group.reduce((total, entry) => total + entry.days31To60, 0).toFixed(2),
        group.reduce((total, entry) => total + entry.days61To90, 0).toFixed(2),
        group.reduce((total, entry) => total + entry.daysOver90, 0).toFixed(2),
      ]);
      for (const entry of group) {
        const { invoice } = entry;
        pushCsvRow([
          asOfDate,
          "Invoice detail",
          invoice.customerName,
          invoice.currency,
          invoice.invoiceNo,
          invoice.jobNo,
          invoice.customerPO,
          invoice.status.replaceAll("_", " "),
          invoice.issuedAt.slice(0, 10),
          invoice.dueAt.slice(0, 10),
          invoice.totalAmount,
          invoice.amountDebited,
          invoice.amountPaid,
          invoice.amountCredited,
          entry.balance.toFixed(2),
          entry.customerCredit.toFixed(2),
          entry.daysOverdue,
          entry.current.toFixed(2),
          entry.days1To30.toFixed(2),
          entry.days31To60.toFixed(2),
          entry.days61To90.toFixed(2),
          entry.daysOver90.toFixed(2),
        ]);
      }
    }

    const csv = `\uFEFF${reportRows.map((row) =>
      row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","),
    ).join("\r\n")}`;
    const blobUrl = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    const customerSlug = customerFilter === "all"
      ? "all-customers"
      : customerFilter.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    link.href = blobUrl;
    link.download = `customer-aging-${customerSlug || "customer"}-${asOfDate}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 0);
  };

  return (
    <div className="production-invoice-board">
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">ACCOUNTS RECEIVABLE</span>
            <h2>Issue a customer invoice</h2>
          </div>
          {workspaces.length > 1 && (
            <label className="production-workspace-filter">
              <span>Workspace</span>
              <select onChange={(event) => changeWorkspace(event.target.value)} value={workspaceId}>
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className="production-invoice-disclaimer">
          Invoices use a default 16% VAT rate for taxable customers; VAT-exempt customers are not charged VAT. KRA eTIMS configuration is still in development.
        </p>
        <form className="production-reel-form" onSubmit={createInvoice}>
          <div className="production-invoice-form-grid">
            <label className="production-order-booking-field">
              <span>Delivered dispatch</span>
              <select
                onChange={(event) => changeDispatch(event.target.value)}
                required
                value={selectedDispatchId}
              >
                <option value="">Select an uninvoiced delivery</option>
                {deliveredDispatches.map((dispatch) => (
                  <option key={dispatch.id} value={dispatch.id}>
                    {dispatch.deliveryNoteNo} · {dispatch.jobNo} · {dispatch.customer}
                  </option>
                ))}
              </select>
            </label>
            <label className="production-order-booking-field">
              <span>Due date</span>
              <input onChange={(event) => setDueDate(event.target.value)} required type="date" value={dueDate} />
            </label>
            {selectedDispatch?.quotedUnitPrice ? (
              <div className="production-invoice-rate">
                <span>Approved quote rate</span>
                <strong>
                  {formatInvoiceUnitPrice(selectedDispatch.quotedUnitPrice, selectedDispatch.quoteCurrency ?? "KES")} / unit
                </strong>
              </div>
            ) : (
              <>
                <label className="production-order-booking-field">
                  <span>Unit price (required when no quote price is available)</span>
                  <input
                    min="0.0001"
                    onChange={(event) => setManualUnitPrice(event.target.value)}
                    required
                    step="0.0001"
                    type="number"
                    value={manualUnitPrice}
                  />
                </label>
                <label className="production-order-booking-field">
                  <span>Currency</span>
                  <select
                    onChange={(event) => {
                      const currency = event.target.value;
                      if (isProductionInvoiceCurrency(currency)) {
                        setManualCurrency(currency);
                      }
                    }}
                    value={manualCurrency}
                  >
                    {PRODUCTION_INVOICE_CURRENCIES.map((currency) => (
                      <option key={currency} value={currency}>{currency}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
          {selectedDispatch && (
            <p className="production-reel-stock-note">
              {selectedDispatch.jobNo} · {selectedDispatch.customer} · {selectedDispatch.lines.reduce((total, line) => total + line.quantity, 0).toLocaleString("en-KE")} delivered units
              {selectedDispatch.quotedUnitPrice
                ? " · Invoice rate will use the converted quote snapshot."
                : " · Enter the agreed unit rate; this value will be stored as the invoice price snapshot."}
            </p>
          )}
          <div className="production-supply-form-actions">
            <span>Each delivered dispatch can be invoiced once; partial deliveries are invoiced separately.</span>
            <button className="production-primary-button" disabled={isSaving || !deliveredDispatches.length} type="submit">
              {isSaving ? "Issuing…" : "Issue invoice"}
            </button>
          </div>
        </form>
        {status && <p className="production-quote-message" role={hasError ? "alert" : "status"}>{status}</p>}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">CUSTOMER STATEMENT & AGING</span>
            <h2>{customerFilter === "all" ? "All customer balances" : customerFilter}</h2>
          </div>
          <div className="production-aging-actions">
            <button
              className="production-table-action"
              disabled={!statementInvoices.length}
              onClick={downloadAgingReport}
              type="button"
            >
              Download aging report (CSV)
            </button>
            <label className="production-workspace-filter">
              <span>Customer statement</span>
              <select onChange={(event) => setCustomerFilter(event.target.value)} value={customerFilter}>
                <option value="all">All customers</option>
                {customers.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
              </select>
            </label>
          </div>
        </div>
        {customerBalances.length ? (
          <div className="production-invoice-aging-grid">
            {customerBalances.map((balance) => (
              <article className="production-invoice-aging-card" key={balance.currency}>
                <strong>{balance.currency} aging</strong>
                <span>Current · {formatQuoteAmount(String(balance.current), balance.currency)}</span>
                <span>1–30 days · {formatQuoteAmount(String(balance.days1To30), balance.currency)}</span>
                <span>31–60 days · {formatQuoteAmount(String(balance.days31To60), balance.currency)}</span>
                <span>61–90 days · {formatQuoteAmount(String(balance.days61To90), balance.currency)}</span>
                <span>Over 90 days · {formatQuoteAmount(String(balance.daysOver90), balance.currency)}</span>
              </article>
            ))}
          </div>
        ) : (
          <p className="production-chart-empty">Customer statements and aging will appear when invoices are issued.</p>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">INVOICE REGISTER</span>
            <h2>{customerFilter === "all" ? "Invoices and collections" : `Statement · ${customerFilter}`}</h2>
          </div>
          <span className="production-panel-total">{filteredInvoices.length} invoices</span>
        </div>
        <div className="production-job-filters production-job-filters-with-dates">
          <label className="production-catalog-search">
            <span>Search invoices</span>
            <input
              aria-label="Search invoices"
              onChange={(event) => setInvoiceSearch(event.currentTarget.value)}
              placeholder="Invoice, customer, job, PO…"
              type="search"
              value={invoiceSearch}
            />
          </label>
          <label className="production-workspace-filter">
            <span>Invoice status</span>
            <select
              aria-label="Filter invoices by status"
              onChange={(event) => setInvoiceStatusFilter(event.currentTarget.value)}
              value={invoiceStatusFilter}
            >
              <option value="all">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="PARTIALLY_PAID">Partially paid</option>
              <option value="PAID">Paid</option>
              <option value="CREDITED">Credited</option>
            </select>
          </label>
          <label className="production-catalog-search">
            <span>Issued from</span>
            <input
              aria-label="Filter invoices issued from date"
              onChange={(event) => setInvoiceDateFrom(event.currentTarget.value)}
              type="date"
              value={invoiceDateFrom}
            />
          </label>
          <label className="production-catalog-search">
            <span>Issued to</span>
            <input
              aria-label="Filter invoices issued to date"
              onChange={(event) => setInvoiceDateTo(event.currentTarget.value)}
              type="date"
              value={invoiceDateTo}
            />
          </label>
        </div>
        {filteredInvoices.length ? (
          <div className="production-invoice-list">
            {filteredInvoices.map((invoice) => {
              const rawBalance = Number(invoice.totalAmount) + Number(invoice.amountDebited) -
                Number(invoice.amountPaid) - Number(invoice.amountCredited);
              const balance = Math.max(0, rawBalance);
              const customerCredit = Math.max(0, -rawBalance);
              return (
                <article className="production-invoice-card" key={invoice.id}>
                  <div className="production-warehouse-dispatch-heading">
                    <div>
                      <strong>{invoice.invoiceNo} · {invoice.customerName}</strong>
                      <span>{invoice.jobNo} · {invoice.jobName} · {invoice.deliveryNoteNo}</span>
                    </div>
                    <span className={`production-schedule-status${invoice.status === "PAID" || invoice.status === "CREDITED" ? " status-completed" : ""}`}>
                      {invoice.status.replaceAll("_", " ")}
                    </span>
                  </div>
                  <div className="production-invoice-amount-grid">
                    <div><span>Issued / due</span><strong>{new Date(invoice.issuedAt).toLocaleDateString("en-KE")} / {new Date(invoice.dueAt).toLocaleDateString("en-KE")}</strong></div>
                    <div><span>Delivered quantity</span><strong>{invoice.quantity.toLocaleString("en-KE")} units</strong></div>
                    <div><span>Invoice total</span><strong>{formatQuoteAmount(invoice.totalAmount, invoice.currency)}</strong></div>
                    <div><span>Debit notes</span><strong>{formatQuoteAmount(invoice.amountDebited, invoice.currency)}</strong></div>
                    <div><span>Collected</span><strong>{formatQuoteAmount(invoice.amountPaid, invoice.currency)}</strong></div>
                    <div><span>Credited</span><strong>{formatQuoteAmount(invoice.amountCredited, invoice.currency)}</strong></div>
                    <div><span>Balance due</span><strong>{formatQuoteAmount(String(balance), invoice.currency)}</strong></div>
                    {customerCredit > 0 && (
                      <div>
                        <span>Customer credit / refund due</span>
                        <strong>{formatQuoteAmount(String(customerCredit), invoice.currency)}</strong>
                      </div>
                    )}
                  </div>
                  {invoice.customerPO && <p className="production-invoice-reference">Customer PO: {invoice.customerPO}</p>}
                  {(invoice.payments.length > 0 || invoice.creditNotes.length > 0 || invoice.debitNotes.length > 0) && (
                    <details className="production-invoice-transactions">
                      <summary>
                        {invoice.payments.length} payments · {invoice.creditNotes.length} credit notes · {invoice.debitNotes.length} debit notes
                      </summary>
                      <ul>
                        {invoice.payments.map((payment) => (
                          <li key={payment.paymentNo}>
                            {payment.paymentNo} · {payment.method.replaceAll("_", " ")} · {formatQuoteAmount(payment.amount, invoice.currency)} · {new Date(payment.paidAt).toLocaleDateString("en-KE")}
                            {payment.reference && ` · ${payment.reference}`}
                          </li>
                        ))}
                        {invoice.creditNotes.map((credit) => (
                          <li key={credit.creditNoteNo}>
                            {credit.creditNoteNo} · credit {formatQuoteAmount(credit.amount, invoice.currency)} · {credit.reason}
                            {credit.adjustmentType === "PRICE_DIFFERENCE" &&
                              credit.previousUnitPrice !== null &&
                              credit.revisedUnitPrice !== null &&
                              ` · unit price ${formatInvoiceUnitPrice(credit.previousUnitPrice, invoice.currency)} → ${formatInvoiceUnitPrice(credit.revisedUnitPrice, invoice.currency)}`}
                          </li>
                        ))}
                        {invoice.debitNotes.map((debit) => (
                          <li key={debit.debitNoteNo}>
                            {debit.debitNoteNo} · debit {formatQuoteAmount(debit.amount, invoice.currency)} · {debit.reason}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <div className="production-warehouse-dispatch-actions">
                    <button className="production-table-action" onClick={() => setSelectedInvoiceId(invoice.id)} type="button">
                      View / print invoice
                    </button>
                    {balance > 0 && (
                      <button className="production-table-action" onClick={() => openEditor(invoice, "payment")} type="button">
                        Record payment
                      </button>
                    )}
                    <button className="production-table-action" onClick={() => openEditor(invoice, "credit")} type="button">
                      Issue credit note
                    </button>
                  </div>
                  {editor?.invoiceId === invoice.id && (
                    editor.mode === "payment" ? (
                      <form className="production-invoice-adjustment-form" onSubmit={submitPayment}>
                        <label className="production-order-booking-field">
                          <span>Payment amount ({invoice.currency})</span>
                          <input min="0.01" onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))} required step="0.01" type="number" value={paymentForm.amount} />
                        </label>
                        <label className="production-order-booking-field">
                          <span>Method</span>
                          <select
                            onChange={(event) => {
                              const method = event.target.value;
                              if (isProductionPaymentMethod(method)) {
                                setPaymentForm((current) => ({ ...current, method }));
                              }
                            }}
                            value={paymentForm.method}
                          >
                            {PRODUCTION_PAYMENT_METHODS.map((method) => (
                              <option key={method} value={method}>{method.replaceAll("_", " ")}</option>
                            ))}
                          </select>
                        </label>
                        <label className="production-order-booking-field">
                          <span>Payment date</span>
                          <input onChange={(event) => setPaymentForm((current) => ({ ...current, paidAt: event.target.value }))} required type="date" value={paymentForm.paidAt} />
                        </label>
                        <label className="production-order-booking-field">
                          <span>Reference</span>
                          <input maxLength={120} onChange={(event) => setPaymentForm((current) => ({ ...current, reference: event.target.value }))} value={paymentForm.reference} />
                        </label>
                        <label className="production-order-booking-field">
                          <span>Notes</span>
                          <input maxLength={500} onChange={(event) => setPaymentForm((current) => ({ ...current, notes: event.target.value }))} value={paymentForm.notes} />
                        </label>
                        <div className="production-supply-form-actions">
                          <button className="production-table-action" onClick={() => setEditor(null)} type="button">Cancel</button>
                          <button className="production-primary-button" disabled={isSaving} type="submit">{isSaving ? "Saving…" : "Save payment"}</button>
                        </div>
                      </form>
                    ) : (
                      <form className="production-invoice-adjustment-form" onSubmit={submitCreditNote}>
                        <label className="production-order-booking-field">
                          <span>Credit method</span>
                          <select
                            onChange={(event) => {
                              const type = event.target.value;
                              if (type === "MANUAL" || type === "PRICE_DIFFERENCE") {
                                setCreditForm((current) => ({ ...current, type }));
                              }
                            }}
                            value={creditForm.type}
                          >
                            <option value="MANUAL">Manual credit amount</option>
                            <option value="PRICE_DIFFERENCE">Price difference</option>
                          </select>
                        </label>
                        {creditForm.type === "PRICE_DIFFERENCE" ? (
                          <>
                            <p className="production-invoice-disclaimer">
                              Current unit price: {formatInvoiceUnitPrice(
                                invoice.creditNotes.find((note) =>
                                  note.adjustmentType === "PRICE_DIFFERENCE" &&
                                  note.revisedUnitPrice !== null,
                                )?.revisedUnitPrice ?? invoice.unitPrice,
                                invoice.currency,
                              )} · credit includes VAT at {Number(invoice.vatRate)}%.
                            </p>
                            <label className="production-order-booking-field">
                              <span>Revised unit price ({invoice.currency})</span>
                              <input
                                max={invoice.creditNotes.find((note) =>
                                  note.adjustmentType === "PRICE_DIFFERENCE" &&
                                  note.revisedUnitPrice !== null,
                                )?.revisedUnitPrice ?? invoice.unitPrice}
                                min="0"
                                onChange={(event) => setCreditForm((current) => ({
                                  ...current,
                                  revisedUnitPrice: event.target.value,
                                }))}
                                required
                                step="0.0001"
                                type="number"
                                value={creditForm.revisedUnitPrice}
                              />
                            </label>
                          </>
                        ) : (
                          <label className="production-order-booking-field">
                            <span>Credit amount ({invoice.currency})</span>
                            <input
                              max={balance}
                              min="0.01"
                              onChange={(event) => setCreditForm((current) => ({
                                ...current,
                                amount: event.target.value,
                              }))}
                              required
                              step="0.01"
                              type="number"
                              value={creditForm.amount}
                            />
                          </label>
                        )}
                        <label className="production-order-booking-field">
                          <span>Reason</span>
                          <input maxLength={500} onChange={(event) => setCreditForm((current) => ({ ...current, reason: event.target.value }))} required value={creditForm.reason} />
                        </label>
                        <label className="production-order-booking-field">
                          <span>Notes</span>
                          <input maxLength={500} onChange={(event) => setCreditForm((current) => ({ ...current, notes: event.target.value }))} value={creditForm.notes} />
                        </label>
                        <div className="production-supply-form-actions">
                          <button className="production-table-action" onClick={() => setEditor(null)} type="button">Cancel</button>
                          <button
                            className="production-primary-button"
                            disabled={isSaving || (creditForm.type === "MANUAL" && balance <= 0)}
                            type="submit"
                          >
                            {isSaving ? "Saving…" : "Issue credit note"}
                          </button>
                        </div>
                      </form>
                    )
                  )}
                </article>
              );
            })}
          </div>
        ) : statementInvoices.length ? (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiDollarSign /></span>
            <h3>No matching invoices</h3>
            <p>Try changing your search or filters.</p>
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiDollarSign /></span>
            <h3>No invoices for this statement</h3>
            <p>Delivered orders can be invoiced above; payment and credit activity will appear in the customer statement.</p>
          </div>
        )}
      </section>

      {selectedInvoice && (
        <dialog
          aria-labelledby="production-invoice-preview-title"
          className="production-artwork-history-dialog production-invoice-dialog"
          onCancel={(event) => {
            event.preventDefault();
            setSelectedInvoiceId("");
          }}
          ref={invoiceDialogRef}
        >
          <div>
            <section className="production-print-invoice">
              <header className="production-invoice-header">
                <div className={`production-invoice-brand${selectedWorkspace?.logoUrl ? "" : " is-packstudio"}`}>
                  <Image
                    alt={selectedWorkspace?.logoUrl ? `${selectedWorkspace.name} logo` : "PackStudio"}
                    height={64}
                    src={selectedWorkspace?.logoUrl || "/packstudio-wordmark.png"}
                    unoptimized
                    width={220}
                  />
                  <span>{selectedWorkspace?.name || "PackStudio"}</span>
                </div>
                <div className="production-invoice-title">
                  <span>INVOICE</span>
                  <h2 id="production-invoice-preview-title">{selectedInvoice.invoiceNo}</h2>
                  <div className="production-invoice-actions production-no-print">
                    <button className="production-primary-button" onClick={printInvoice} type="button">
                      Print invoice
                    </button>
                    <button
                      aria-label="Close invoice preview"
                      className="production-table-action"
                      onClick={() => setSelectedInvoiceId("")}
                      type="button"
                    >
                      <FiX aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </header>
              <dl className="production-delivery-note-details">
                <div><dt>Customer</dt><dd>{selectedInvoice.customerName}</dd></div>
                <div><dt>Job</dt><dd>{selectedInvoice.jobNo} · {selectedInvoice.jobName}</dd></div>
                <div><dt>Customer PO</dt><dd>{selectedInvoice.customerPO || "—"}</dd></div>
                <div><dt>Issue date</dt><dd>{new Date(selectedInvoice.issuedAt).toLocaleDateString("en-KE")}</dd></div>
                <div><dt>Due date</dt><dd>{new Date(selectedInvoice.dueAt).toLocaleDateString("en-KE")}</dd></div>
                <div><dt>Delivery note</dt><dd>{selectedInvoice.deliveryNoteNo}</dd></div>
                <div><dt>VAT treatment</dt><dd>{selectedInvoice.vatExempt ? "VAT exempt" : `Taxable · ${selectedInvoiceVatRate}% VAT`}</dd></div>
              </dl>
              <table className="production-delivery-note-table">
                <thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead>
                <tbody>
                  <tr>
                    <td>Carton order · {selectedInvoice.jobName}</td>
                    <td>{selectedInvoice.quantity.toLocaleString("en-KE")}</td>
                    <td>{formatInvoiceUnitPrice(selectedInvoice.unitPrice, selectedInvoice.currency)}</td>
                    <td>{formatQuoteAmount(selectedInvoice.subtotalAmount, selectedInvoice.currency)}</td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr><th colSpan={3}>Subtotal</th><th>{formatQuoteAmount(selectedInvoice.subtotalAmount, selectedInvoice.currency)}</th></tr>
                  <tr><th colSpan={3}>{selectedInvoice.vatExempt ? "VAT exempt" : `VAT (${selectedInvoiceVatRate}%)`}</th><th>{formatQuoteAmount(selectedInvoice.vatAmount, selectedInvoice.currency)}</th></tr>
                  {selectedInvoice.debitNotes.map((debit) => (
                    <tr key={debit.debitNoteNo}>
                      <th colSpan={3}>Debit note · {debit.reason}</th>
                      <th>{formatQuoteAmount(debit.amount, selectedInvoice.currency)}</th>
                    </tr>
                  ))}
                  {selectedInvoice.creditNotes.map((credit) => (
                    <tr key={credit.creditNoteNo}>
                      <th colSpan={3}>
                        Credit note · {credit.reason}
                        {credit.adjustmentType === "PRICE_DIFFERENCE" &&
                          credit.previousUnitPrice !== null &&
                          credit.revisedUnitPrice !== null &&
                          ` · unit price ${formatInvoiceUnitPrice(credit.previousUnitPrice, selectedInvoice.currency)} → ${formatInvoiceUnitPrice(credit.revisedUnitPrice, selectedInvoice.currency)}`}
                      </th>
                      <th>− {formatQuoteAmount(credit.amount, selectedInvoice.currency)}</th>
                    </tr>
                  ))}
                  <tr><th colSpan={3}>Invoice total</th><th>{formatQuoteAmount(selectedInvoice.totalAmount, selectedInvoice.currency)}</th></tr>
                  <tr><th colSpan={3}>Total including debit notes</th><th>{formatQuoteAmount(String(Number(selectedInvoice.totalAmount) + Number(selectedInvoice.amountDebited)), selectedInvoice.currency)}</th></tr>
                  <tr><th colSpan={3}>Payments / credits</th><th>{formatQuoteAmount(String(Number(selectedInvoice.amountPaid) + Number(selectedInvoice.amountCredited)), selectedInvoice.currency)}</th></tr>
                  <tr><th colSpan={3}>Balance due</th><th>{formatQuoteAmount(String(Math.max(0, selectedInvoiceBalance)), selectedInvoice.currency)}</th></tr>
                  {selectedInvoiceCustomerCredit > 0 && (
                    <tr>
                      <th colSpan={3}>Customer credit / refund due</th>
                      <th>{formatQuoteAmount(String(selectedInvoiceCustomerCredit), selectedInvoice.currency)}</th>
                    </tr>
                  )}
                </tfoot>
              </table>
              <p className="production-invoice-disclaimer">
                VAT is included in the invoice total according to the customer’s recorded tax treatment. This operational invoice is not eTIMS-verified.
              </p>
            </section>
          </div>
        </dialog>
      )}
    </div>
  );
}

function ProductionInvoiceNotesBoard({
  workspaces,
  invoices,
  preferredWorkspaceId,
  onSaved,
  kind,
}: {
  workspaces: ProductionDashboardWorkspace[];
  invoices: ProductionDashboardInvoice[];
  preferredWorkspaceId: string;
  onSaved: () => void;
  kind: "credit" | "debit";
}) {
  const [workspaceId, setWorkspaceId] = useState(
    preferredWorkspaceId || workspaces[0]?.id || "",
  );
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [noteSearch, setNoteSearch] = useState("");
  const [noteCustomerFilter, setNoteCustomerFilter] = useState("all");
  const [noteTypeFilter, setNoteTypeFilter] = useState("all");
  const [noteDateFrom, setNoteDateFrom] = useState("");
  const [noteDateTo, setNoteDateTo] = useState("");
  const [form, setForm] = useState({
    type: "PRICE_DIFFERENCE" as "MANUAL" | "PRICE_DIFFERENCE",
    amount: "",
    revisedUnitPrice: "",
    reason: "",
    notes: "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const isCredit = kind === "credit";
  const workspaceInvoices = invoices.filter(
    (invoice) => invoice.workspaceId === workspaceId,
  );
  const eligibleInvoices = workspaceInvoices;
  const selectedInvoice = eligibleInvoices.find(
    (invoice) => invoice.id === selectedInvoiceId,
  );
  const selectedBalance = selectedInvoice
    ? Number(selectedInvoice.totalAmount) + Number(selectedInvoice.amountDebited) -
      Number(selectedInvoice.amountPaid) - Number(selectedInvoice.amountCredited)
    : 0;
  const currentUnitPrice = selectedInvoice
    ? selectedInvoice.creditNotes.find((note) =>
        note.adjustmentType === "PRICE_DIFFERENCE" && note.revisedUnitPrice !== null,
      )?.revisedUnitPrice ?? selectedInvoice.unitPrice
    : "";
  const history: Array<{
    noteNo: string;
    adjustmentType: "MANUAL" | "PRICE_DIFFERENCE" | "DEBIT_NOTE";
    amount: string;
    previousUnitPrice: string | null;
    revisedUnitPrice: string | null;
    reason: string;
    notes: string;
    issuedAt: string;
    invoiceNo: string;
    customerName: string;
    currency: string;
  }> = [];
  for (const invoice of workspaceInvoices) {
    if (isCredit) {
      for (const note of invoice.creditNotes) {
        history.push({
          noteNo: note.creditNoteNo,
          adjustmentType: note.adjustmentType,
          amount: note.amount,
          previousUnitPrice: note.previousUnitPrice,
          revisedUnitPrice: note.revisedUnitPrice,
          reason: note.reason,
          notes: note.notes,
          issuedAt: note.issuedAt,
          invoiceNo: invoice.invoiceNo,
          customerName: invoice.customerName,
          currency: invoice.currency,
        });
      }
    } else {
      for (const note of invoice.debitNotes) {
        history.push({
          noteNo: note.debitNoteNo,
          adjustmentType: "DEBIT_NOTE",
          amount: note.amount,
          previousUnitPrice: null,
          revisedUnitPrice: null,
          reason: note.reason,
          notes: note.notes,
          issuedAt: note.issuedAt,
          invoiceNo: invoice.invoiceNo,
          customerName: invoice.customerName,
          currency: invoice.currency,
        });
      }
    }
  }
  history.sort((left, right) => right.issuedAt.localeCompare(left.issuedAt));
  const noteCustomers = Array.from(new Set(history.map((note) => note.customerName)))
    .sort((left, right) => left.localeCompare(right));
  const noteQuery = noteSearch.trim().toLowerCase();
  const filteredHistory = history.filter((note) => {
    if (noteCustomerFilter !== "all" && note.customerName !== noteCustomerFilter) return false;
    if (noteTypeFilter !== "all" && note.adjustmentType !== noteTypeFilter) return false;
    const issuedDate = note.issuedAt.slice(0, 10);
    if (noteDateFrom && issuedDate < noteDateFrom) return false;
    if (noteDateTo && issuedDate > noteDateTo) return false;
    if (!noteQuery) return true;
    return [
      note.noteNo,
      note.invoiceNo,
      note.customerName,
      note.reason,
      note.notes,
    ].some((value) => value.toLowerCase().includes(noteQuery));
  });

  const submitNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedInvoice) return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      const body = isCredit
        ? form.type === "PRICE_DIFFERENCE"
          ? {
              type: form.type,
              revisedUnitPrice: form.revisedUnitPrice,
              reason: form.reason,
              notes: form.notes,
            }
          : {
              type: form.type,
              amount: form.amount,
              reason: form.reason,
              notes: form.notes,
            }
        : { amount: form.amount, reason: form.reason, notes: form.notes };
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/invoices/${encodeURIComponent(selectedInvoice.id)}/${kind}-notes`,
        { method: "POST", body: JSON.stringify(body) },
      );
      notifyToast(
        isCredit
          ? form.type === "PRICE_DIFFERENCE"
            ? "Price difference credit issued; any excess is customer credit/refund due."
            : "Credit note issued and applied to the invoice balance."
          : "Debit note issued and added to the invoice balance.",
      );
      setSelectedInvoiceId("");
      setForm({
        type: "PRICE_DIFFERENCE",
        amount: "",
        revisedUnitPrice: "",
        reason: "",
        notes: "",
      });
      onSaved();
    } catch (error) {
      setStatus(
        `Could not issue ${kind} note: ${error instanceof Error ? error.message : String(error)}`,
      );
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="production-invoice-board">
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">
              {isCredit ? "SALES ADJUSTMENTS" : "CUSTOMER CHARGES"}
            </span>
            <h2>Issue a {kind} note</h2>
          </div>
          {workspaces.length > 1 && (
            <label className="production-workspace-filter">
              <span>Workspace</span>
              <select
                onChange={(event) => {
                  setWorkspaceId(event.target.value);
                  setSelectedInvoiceId("");
                  setNoteSearch("");
                  setNoteCustomerFilter("all");
                  setNoteTypeFilter("all");
                  setNoteDateFrom("");
                  setNoteDateTo("");
                  setStatus("");
                }}
                value={workspaceId}
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className="production-invoice-disclaimer">
          {isCredit
            ? "Price-difference credits are calculated from the current and revised unit prices using this invoice’s VAT rate. Any credit beyond the amount due appears as customer credit/refund due."
            : "Debit notes add a charge to the outstanding balance. Enter the total amount, including any VAT that applies."}
        </p>
        {eligibleInvoices.length ? (
          <form className="production-invoice-adjustment-form" onSubmit={submitNote}>
            <label className="production-order-booking-field">
              <span>Invoice</span>
              <select
                onChange={(event) => setSelectedInvoiceId(event.target.value)}
                required
                value={selectedInvoiceId}
              >
                <option value="">Select an invoice</option>
                {eligibleInvoices.map((invoice) => {
                  const balance = Number(invoice.totalAmount) + Number(invoice.amountDebited) -
                    Number(invoice.amountPaid) - Number(invoice.amountCredited);
                  return (
                    <option key={invoice.id} value={invoice.id}>
                      {invoice.invoiceNo} · {invoice.customerName} · Balance {formatQuoteAmount(String(Math.max(0, balance)), invoice.currency)}
                    </option>
                  );
                })}
              </select>
            </label>
            {isCredit && (
              <label className="production-order-booking-field">
                <span>Credit calculation</span>
                <select
                  onChange={(event) => {
                    const type = event.target.value;
                    if (type === "MANUAL" || type === "PRICE_DIFFERENCE") {
                      setForm((current) => ({ ...current, type }));
                    }
                  }}
                  value={form.type}
                >
                  <option value="PRICE_DIFFERENCE">Price difference</option>
                  <option value="MANUAL">Manual credit amount</option>
                </select>
              </label>
            )}
            {isCredit && form.type === "PRICE_DIFFERENCE" ? (
              <>
                {selectedInvoice && (
                  <p className="production-invoice-disclaimer">
                    Current unit price: {formatInvoiceUnitPrice(currentUnitPrice, selectedInvoice.currency)} · VAT: {Number(selectedInvoice.vatRate)}%.
                  </p>
                )}
                <label className="production-order-booking-field">
                  <span>Revised unit price{selectedInvoice ? ` (${selectedInvoice.currency})` : ""}</span>
                  <input
                    max={currentUnitPrice || undefined}
                    min="0"
                    onChange={(event) => setForm((current) => ({
                      ...current,
                      revisedUnitPrice: event.target.value,
                    }))}
                    required
                    step="0.0001"
                    type="number"
                    value={form.revisedUnitPrice}
                  />
                </label>
              </>
            ) : (
              <label className="production-order-booking-field">
                <span>
                  {isCredit ? "Credit amount" : "Debit amount"}
                  {selectedInvoice ? ` (${selectedInvoice.currency})` : ""}
                </span>
                <input
                  max={isCredit ? Math.max(0, selectedBalance) : undefined}
                  min="0.01"
                  onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
                  required
                  step="0.01"
                  type="number"
                  value={form.amount}
                />
              </label>
            )}
            <label className="production-order-booking-field">
              <span>Reason</span>
              <input
                maxLength={500}
                onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
                required
                value={form.reason}
              />
            </label>
            <label className="production-order-booking-field">
              <span>Notes</span>
              <input
                maxLength={500}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                value={form.notes}
              />
            </label>
            {status && (
              <p
                className={hasError ? "production-order-booking-error" : "production-order-booking-status"}
                role={hasError ? "alert" : "status"}
              >
                {status}
              </p>
            )}
            <div className="production-supply-form-actions">
              <button
                className="production-primary-button"
                disabled={
                  isSaving ||
                  !selectedInvoice ||
                  (isCredit && form.type === "MANUAL" && selectedBalance <= 0)
                }
                type="submit"
              >
                {isSaving ? "Saving…" : `Issue ${kind} note`}
              </button>
            </div>
          </form>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiDollarSign /></span>
            <h3>No invoices available</h3>
            <p>
              {isCredit
                ? "Issue an invoice before adding a price-difference credit note."
                : "Issue an invoice before adding a debit note."}
            </p>
          </div>
        )}
      </section>

      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">FINANCE HISTORY</span>
            <h2>{isCredit ? "Credit note register" : "Debit note register"}</h2>
          </div>
          <span className="production-panel-total">{filteredHistory.length} notes</span>
        </div>
        <div className="production-note-filters">
          <label className="production-catalog-search">
            <span>Search {kind} notes</span>
            <input
              aria-label={`Search ${kind} notes`}
              onChange={(event) => setNoteSearch(event.currentTarget.value)}
              placeholder="Note, invoice, customer, reason…"
              type="search"
              value={noteSearch}
            />
          </label>
          <label className="production-workspace-filter">
            <span>Customer</span>
            <select
              aria-label={`Filter ${kind} notes by customer`}
              onChange={(event) => setNoteCustomerFilter(event.currentTarget.value)}
              value={noteCustomerFilter}
            >
              <option value="all">All customers</option>
              {noteCustomers.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
            </select>
          </label>
          {isCredit && (
            <label className="production-workspace-filter">
              <span>Credit type</span>
              <select
                aria-label="Filter credit notes by type"
                onChange={(event) => setNoteTypeFilter(event.currentTarget.value)}
                value={noteTypeFilter}
              >
                <option value="all">All types</option>
                <option value="MANUAL">Manual</option>
                <option value="PRICE_DIFFERENCE">Price difference</option>
              </select>
            </label>
          )}
          <label className="production-catalog-search">
            <span>Issued from</span>
            <input
              aria-label={`Filter ${kind} notes issued from date`}
              onChange={(event) => setNoteDateFrom(event.currentTarget.value)}
              type="date"
              value={noteDateFrom}
            />
          </label>
          <label className="production-catalog-search">
            <span>Issued to</span>
            <input
              aria-label={`Filter ${kind} notes issued to date`}
              onChange={(event) => setNoteDateTo(event.currentTarget.value)}
              type="date"
              value={noteDateTo}
            />
          </label>
        </div>
        {filteredHistory.length ? (
          <div className="production-invoice-list">
            {filteredHistory.map((note) => (
              <article className="production-invoice-card" key={note.noteNo}>
                <div className="production-warehouse-dispatch-heading">
                  <div>
                    <strong>{note.noteNo} · {note.customerName}</strong>
                    <span>{note.invoiceNo} · {new Date(note.issuedAt).toLocaleDateString("en-KE")}</span>
                  </div>
                  <strong>{formatQuoteAmount(note.amount, note.currency)}</strong>
                </div>
                <div className="production-invoice-reference">
                  <strong>{note.reason}</strong>
                  {note.adjustmentType === "PRICE_DIFFERENCE" &&
                    note.previousUnitPrice !== null &&
                    note.revisedUnitPrice !== null && (
                      <span>
                        {" "}· unit price {formatInvoiceUnitPrice(note.previousUnitPrice, note.currency)} → {formatInvoiceUnitPrice(note.revisedUnitPrice, note.currency)}
                      </span>
                    )}
                  {note.notes && <span> · {note.notes}</span>}
                </div>
              </article>
            ))}
          </div>
        ) : history.length ? (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiDollarSign /></span>
            <h3>No matching {kind} notes</h3>
            <p>Try changing your search or filters.</p>
          </div>
        ) : (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiDollarSign /></span>
            <h3>No {kind} notes yet</h3>
            <p>Issued {kind} notes for this workspace will appear here.</p>
          </div>
        )}
      </section>
    </div>
  );
}

function ProductionQuotesBoard({
  workspaces,
  preferredWorkspaceId,
  quotes,
  isAdmin,
  onSaved,
}: {
  workspaces: ProductionDashboardWorkspace[];
  preferredWorkspaceId: string;
  quotes: ProductionDashboardQuote[];
  isAdmin: boolean;
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(
    preferredWorkspaceId || workspaces[0]?.id || "",
  );
  const [form, setForm] = useState<QuoteFormState>(() => ({
    customerId: "",
    currency: "KES",
    validUntil: dateAfterDays(30),
    inquiryReference: "",
    notes: "",
    lines: [emptyQuoteLine()],
  }));
  const [revisionOf, setRevisionOf] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [items, setItems] = useState<ProductionDashboardItem[]>([]);
  const [customers, setCustomers] = useState<ProductionDashboardCustomerSummary[]>([]);
  const [catalogLoadedWorkspaceId, setCatalogLoadedWorkspaceId] = useState("");
  const [catalogRefreshCount, setCatalogRefreshCount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [actionQuoteId, setActionQuoteId] = useState<string | null>(null);
  const [rejectQuoteId, setRejectQuoteId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [conversionQuoteId, setConversionQuoteId] = useState<string | null>(null);
  const [conversionForm, setConversionForm] = useState({
    customerPO: "",
    orderDate: dateKey(new Date()),
    deliveryDate: dateAfterDays(30),
  });
  const [status, setStatus] = useState("");
  const [hasError, setHasError] = useState(false);
  const isLoadingCatalog = Boolean(
    workspaceId && catalogLoadedWorkspaceId !== workspaceId,
  );

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/quotes?catalog=true`,
      { method: "GET" },
    )
      .then((catalog) => {
        if (!active) return;
        if (!Array.isArray(catalog.items) || !Array.isArray(catalog.customers)) {
          throw new Error("The server returned an invalid product or customer list.");
        }
        setItems(catalog.items.filter(isProductionDashboardItem));
        setCustomers(catalog.customers.filter(isProductionDashboardCustomerSummary));
        setCatalogLoadedWorkspaceId(workspaceId);
      })
      .catch((error) => {
        if (!active) return;
        setStatus(`Could not load quotation catalogs: ${error instanceof Error ? error.message : String(error)}`);
        setHasError(true);
        setCatalogLoadedWorkspaceId(workspaceId);
      })
    return () => {
      active = false;
    };
  }, [workspaceId, catalogRefreshCount]);

  const updateLine = (
    index: number,
    field: keyof ProductionQuoteLineInput,
    value: string,
  ) => {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line, lineIndex) =>
        lineIndex === index ? { ...line, [field]: value } : line,
      ),
    }));
  };

  const resetForm = () => {
    setForm({
      customerId: "",
      currency: "KES",
      validUntil: dateAfterDays(30),
      inquiryReference: "",
      notes: "",
      lines: [emptyQuoteLine()],
    });
    setRevisionOf(null);
    setIsFormOpen(false);
  };

  const submitQuote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspaceId) return;
    setIsSaving(true);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/quotes`,
        {
          method: "POST",
          body: JSON.stringify({
            ...form,
            ...(revisionOf ? { revisionOf } : {}),
          }),
        },
      );
      notifyToast(revisionOf ? "Quote revision created as a new draft." : "Draft quote created.");
      setStatus("");
      resetForm();
      onSaved();
    } catch (error) {
      setStatus(`Could not save quote: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const updateQuote = async (
    quote: ProductionDashboardQuote,
    action: "SUBMIT" | "APPROVE" | "REJECT",
    reason = "",
  ) => {
    setActionQuoteId(quote.id);
    setStatus("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(quote.workspaceId)}/quotes/${encodeURIComponent(quote.id)}`,
        { method: "PATCH", body: JSON.stringify({ action, reason }) },
      );
      notifyToast(
        action === "SUBMIT"
          ? "Quote submitted for approval."
          : action === "APPROVE"
            ? "Quote approved."
            : "Quote rejected.",
      );
      setRejectQuoteId(null);
      setRejectReason("");
      onSaved();
    } catch (error) {
      setStatus(`Could not update quote: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setActionQuoteId(null);
    }
  };

  const reviseQuote = (quote: ProductionDashboardQuote) => {
    if (quote.lines.some((line) => !line.itemId)) {
      setStatus("A revision needs each quoted product to still exist in the product catalog.");
      setHasError(true);
      return;
    }
    setWorkspaceId(quote.workspaceId);
    setRevisionOf(quote.id);
    setForm({
      customerId: quote.customer.id,
      currency: quote.currency as QuoteFormState["currency"],
      validUntil: quote.validUntil.slice(0, 10),
      inquiryReference: quote.inquiryReference,
      notes: quote.notes,
      lines: quote.lines.map((line) => ({
        itemId: line.itemId ?? "",
        quantity: String(line.quantity),
        boardAreaM2: line.boardAreaM2,
        boardGsm: line.boardGsm,
        paperCostPerKg: line.paperCostPerKg,
        trimWastePercent: line.trimWastePercent,
        conversionCost: line.conversionCost,
        consumablesCost: line.consumablesCost,
        marginPercent: line.marginPercent,
      })),
    });
    setIsFormOpen(true);
    notifyToast(`Preparing revision of ${quote.quoteNo} v${quote.version}.`, "info");
    setStatus("");
    setHasError(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const convertQuote = async (event: FormEvent<HTMLFormElement>, quote: ProductionDashboardQuote) => {
    event.preventDefault();
    setActionQuoteId(quote.id);
    setStatus("");
    setHasError(false);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(quote.workspaceId)}/quotes/${encodeURIComponent(quote.id)}/convert`,
        { method: "POST", body: JSON.stringify(conversionForm) },
      );
      const jobCount = Array.isArray(result.jobs) ? result.jobs.length : 0;
      notifyToast(`${quote.quoteNo} converted into ${jobCount} order job${jobCount === 1 ? "" : "s"}.`);
      setConversionQuoteId(null);
      onSaved();
    } catch (error) {
      setStatus(`Could not convert quote: ${error instanceof Error ? error.message : String(error)}`);
      setHasError(true);
    } finally {
      setActionQuoteId(null);
    }
  };

  const previewTotals = form.lines.reduce(
    (total, line) => {
      const costs = calculateProductionQuoteLineCosts(line);
      return {
        cost: total.cost + Number(costs?.lineCostTotal ?? 0),
        price: total.price + Number(costs?.linePriceTotal ?? 0),
      };
    },
    { cost: 0, price: 0 },
  );
  const todayKey = new Date().toISOString().slice(0, 10);

  return (
    <div className="production-quotes-board">
      <section className="production-panel production-list-panel">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">SALES & COSTING</span>
            <h2>Customer quotes</h2>
          </div>
          <button
            className="production-primary-button"
            disabled={!workspaceId || isLoadingCatalog}
            onClick={() => setIsFormOpen((open) => !open)}
            type="button"
          >
            {isFormOpen ? "Close quote form" : "Create quote"}
          </button>
        </div>
        {workspaces.length > 1 && (
          <label className="production-order-booking-field production-quote-workspace">
            <span>Quotation workspace</span>
            <select
              onChange={(event) => {
                setWorkspaceId(event.target.value);
                setItems([]);
                setCustomers([]);
                setCatalogLoadedWorkspaceId("");
                setForm((current) => ({ ...current, customerId: "", lines: [emptyQuoteLine()] }));
                setRevisionOf(null);
                setStatus("");
                setHasError(false);
              }}
              value={workspaceId}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
              ))}
            </select>
          </label>
        )}
        {isFormOpen && (
          <form className="production-quote-form" onSubmit={submitQuote}>
            <div className="production-quote-form-heading">
              <div>
                <h3>{revisionOf ? "Create quote revision" : "New customer quotation"}</h3>
                <p>Enter the developed board area and actual paper rates; no carton-area dimensions are inferred.</p>
              </div>
              <span>{workspaces.find((workspace) => workspace.id === workspaceId)?.name}</span>
            </div>
            <div className="production-quote-header-grid">
              <label className="production-order-booking-field">
                <span>Customer</span>
                <select
                  onChange={(event) => setForm((current) => ({ ...current, customerId: event.target.value }))}
                  required
                  value={form.customerId}
                >
                  <option value="">Select a customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>{customer.name}</option>
                  ))}
                </select>
              </label>
              <label className="production-order-booking-field">
                <span>Currency</span>
                <select
                  onChange={(event) =>
                    setForm((current) => ({ ...current, currency: event.target.value as QuoteFormState["currency"] }))
                  }
                  value={form.currency}
                >
                  <option value="KES">KES</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                </select>
              </label>
              <label className="production-order-booking-field">
                <span>Valid until</span>
                <input
                  min={todayKey}
                  onChange={(event) => setForm((current) => ({ ...current, validUntil: event.target.value }))}
                  required
                  type="date"
                  value={form.validUntil}
                />
              </label>
              <label className="production-order-booking-field">
                <span>Inquiry / RFQ reference</span>
                <input
                  maxLength={80}
                  onChange={(event) => setForm((current) => ({ ...current, inquiryReference: event.target.value }))}
                  value={form.inquiryReference}
                />
              </label>
              <label className="production-order-booking-field production-quote-notes">
                <span>Requirements / notes</span>
                <textarea
                  maxLength={2000}
                  onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                  value={form.notes}
                />
              </label>
            </div>
            <div className="production-quote-lines">
              <div className="production-quote-lines-heading">
                <h3>Costed products</h3>
                <button
                  className="production-table-action"
                  onClick={() => setForm((current) => ({ ...current, lines: [...current.lines, emptyQuoteLine()] }))}
                  type="button"
                >
                  Add product line
                </button>
              </div>
              {form.lines.map((line, index) => {
                const costs = calculateProductionQuoteLineCosts(line);
                return (
                  <fieldset className="production-quote-line" key={`${index}-${line.itemId}`}>
                    <legend>Product {index + 1}</legend>
                    <div className="production-quote-line-grid">
                      <label className="production-order-booking-field">
                        <span>Product</span>
                        <select
                          onChange={(event) => updateLine(index, "itemId", event.target.value)}
                          required
                          value={line.itemId}
                        >
                          <option value="">Select an item</option>
                          {items.map((item) => (
                            <option key={item.id} value={item.id}>{item.itemCode} · {item.name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="production-order-booking-field">
                        <span>Quantity</span>
                        <input
                          min="1"
                          max="2147483647"
                          onChange={(event) => updateLine(index, "quantity", event.target.value)}
                          required
                          step="1"
                          type="number"
                          value={line.quantity}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Developed board area (m² / unit)</span>
                        <input
                          min="0.0001"
                          max="1000"
                          onChange={(event) => updateLine(index, "boardAreaM2", event.target.value)}
                          required
                          step="0.0001"
                          type="number"
                          value={line.boardAreaM2}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Board GSM</span>
                        <input
                          min="0.0001"
                          max="5000"
                          onChange={(event) => updateLine(index, "boardGsm", event.target.value)}
                          required
                          step="0.001"
                          type="number"
                          value={line.boardGsm}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Paper cost / kg ({form.currency})</span>
                        <input
                          min="0.0001"
                          max="1000000"
                          onChange={(event) => updateLine(index, "paperCostPerKg", event.target.value)}
                          required
                          step="0.0001"
                          type="number"
                          value={line.paperCostPerKg}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Trim waste (%)</span>
                        <input
                          min="0"
                          max="200"
                          onChange={(event) => updateLine(index, "trimWastePercent", event.target.value)}
                          required
                          step="0.001"
                          type="number"
                          value={line.trimWastePercent}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Conversion cost / unit ({form.currency})</span>
                        <input
                          min="0"
                          max="1000000"
                          onChange={(event) => updateLine(index, "conversionCost", event.target.value)}
                          required
                          step="0.0001"
                          type="number"
                          value={line.conversionCost}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Consumables / unit ({form.currency})</span>
                        <input
                          min="0"
                          max="1000000"
                          onChange={(event) => updateLine(index, "consumablesCost", event.target.value)}
                          required
                          step="0.0001"
                          type="number"
                          value={line.consumablesCost}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Gross margin (%)</span>
                        <input
                          min="0"
                          max="80"
                          onChange={(event) => updateLine(index, "marginPercent", event.target.value)}
                          required
                          step="0.001"
                          type="number"
                          value={line.marginPercent}
                        />
                      </label>
                    </div>
                    <div className="production-quote-line-summary">
                      {costs
                        ? <>Unit cost <strong>{formatQuoteAmount(costs.unitCost, form.currency)}</strong> · Quote price / unit <strong>{formatQuoteAmount(costs.unitPrice, form.currency)}</strong> · Line total <strong>{formatQuoteAmount(costs.linePriceTotal, form.currency)}</strong></>
                        : "Complete valid cost inputs to preview this line."}
                      {form.lines.length > 1 && (
                        <button
                          aria-label={`Remove product ${index + 1}`}
                          className="production-table-action"
                          onClick={() => setForm((current) => ({
                            ...current,
                            lines: current.lines.filter((_, lineIndex) => lineIndex !== index),
                          }))}
                          type="button"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </fieldset>
                );
              })}
            </div>
            <div className="production-quote-preview">
              <span>Estimated cost <strong>{formatQuoteAmount(previewTotals.cost, form.currency)}</strong></span>
              <span>Quote total <strong>{formatQuoteAmount(previewTotals.price, form.currency)}</strong></span>
            </div>
            <div className="production-supply-form-actions">
              <span>Material cost = area × GSM × paper rate, adjusted for trim waste; selling price uses gross margin.</span>
              <div>
                <button className="production-table-action" onClick={resetForm} type="button">Cancel</button>
                <button className="production-primary-button" disabled={isSaving || isLoadingCatalog} type="submit">
                  {isSaving ? "Saving…" : revisionOf ? "Save revision draft" : "Save draft quote"}
                </button>
              </div>
            </div>
          </form>
        )}

        {status && (
          <p className="production-quote-message" role={hasError ? "alert" : "status"}>
            {status}
            {status.startsWith("Could not load quotation catalogs:") && (
              <button
                className="production-table-action"
                onClick={() => {
                  setCatalogLoadedWorkspaceId("");
                  setCatalogRefreshCount((count) => count + 1);
                }}
                type="button"
              >
                Retry catalog load
              </button>
            )}
          </p>
        )}
        {!quotes.length ? (
          <div className="production-empty-state">
            <span className="production-empty-mark" aria-hidden="true"><FiDollarSign /></span>
            <h3>No quotations yet</h3>
            <p>Create a costed quote using customer requirements and current paper rates.</p>
          </div>
        ) : (
          <div className="production-quote-list">
            {quotes.map((quote) => {
              const role = workspaces.find((workspace) => workspace.id === quote.workspaceId)?.role;
              const canApprove = isAdmin || hasProductionRole(role ?? "", "PRODUCTION");
              const canSubmit = isAdmin ||
                hasProductionRole(role ?? "", "ORDER_BOOKER") ||
                hasProductionRole(role ?? "", "PRODUCTION");
              const expired = quote.validUntil.slice(0, 10) < todayKey;
              const isExpired = expired && (quote.status === "SUBMITTED" || quote.status === "APPROVED");
              const displayStatus = isExpired ? "EXPIRED" : quote.status;
              return (
                <article className="production-quote-card" key={quote.id}>
                  <div className="production-quote-card-header">
                    <div>
                      <span className={`production-quote-status status-${displayStatus.toLowerCase()}`}>{displayStatus}</span>
                      <h3>{quote.quoteNo} <small>v{quote.version}</small></h3>
                      <p>{quote.customer.name} · {quote.workspaceName}</p>
                    </div>
                    <div className="production-quote-total">
                      <span>Quote total</span>
                      <strong>{formatQuoteAmount(quote.totalPrice, quote.currency)}</strong>
                      <small>Cost {formatQuoteAmount(quote.totalCost, quote.currency)}</small>
                    </div>
                  </div>
                  <div className="production-quote-meta">
                    <span>Valid until {formatDate(quote.validUntil.slice(0, 10))}</span>
                    <span>{quote.inquiryReference ? `RFQ ${quote.inquiryReference}` : "No RFQ reference"}</span>
                    <span>Prepared by {quote.createdByName}</span>
                    {quote.approvedAt && <span>Approved by {quote.approvedByName}</span>}
                  </div>
                  <div className="production-table-scroll">
                    <table className="production-jobs-table production-quote-table">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Carton / board spec</th>
                          <th className="production-number-cell">Qty</th>
                          <th className="production-number-cell">Unit cost</th>
                          <th className="production-number-cell">Unit price</th>
                          <th className="production-number-cell">Line total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {quote.lines.map((line) => (
                          <tr key={line.id}>
                            <td><strong>{line.itemCode}</strong><br />{line.itemName}</td>
                            <td>{quoteLineSpec(line)}</td>
                            <td className="production-number-cell">{line.quantity.toLocaleString("en-KE")}</td>
                            <td className="production-number-cell">{formatQuoteAmount(line.unitCost, quote.currency)}</td>
                            <td className="production-number-cell">{formatQuoteAmount(line.unitPrice, quote.currency)}</td>
                            <td className="production-number-cell">{formatQuoteAmount(line.linePriceTotal, quote.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {quote.notes && <p className="production-quote-notes-display">{quote.notes}</p>}
                  {quote.rejectionReason && <p className="production-quote-rejection">Rejection reason: {quote.rejectionReason}</p>}
                  <div className="production-quote-actions">
                    {quote.status === "DRAFT" && canSubmit && (
                      <button
                        className="production-table-action"
                        disabled={actionQuoteId === quote.id}
                        onClick={() => updateQuote(quote, "SUBMIT")}
                        type="button"
                      >
                        Submit for approval
                      </button>
                    )}
                    {quote.status === "SUBMITTED" && canApprove && !isExpired && (
                      <>
                        <button
                          className="production-table-action"
                          disabled={actionQuoteId === quote.id}
                          onClick={() => updateQuote(quote, "APPROVE")}
                          type="button"
                        >
                          Approve
                        </button>
                        <button
                          className="production-table-action"
                          onClick={() => {
                            setRejectQuoteId(rejectQuoteId === quote.id ? null : quote.id);
                            setRejectReason("");
                          }}
                          type="button"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {quote.status === "APPROVED" && !isExpired && (
                      <button
                        className="production-table-action"
                        onClick={() => {
                          setConversionQuoteId(conversionQuoteId === quote.id ? null : quote.id);
                          setConversionForm({
                            customerPO: "",
                            orderDate: dateKey(new Date()),
                            deliveryDate: dateAfterDays(30),
                          });
                        }}
                        type="button"
                      >
                        Convert to order
                      </button>
                    )}
                    {["DRAFT", "REJECTED", "APPROVED"].includes(quote.status) && (
                      <button
                        className="production-table-action"
                        onClick={() => reviseQuote(quote)}
                        type="button"
                      >
                        Create revision
                      </button>
                    )}
                  </div>
                  {rejectQuoteId === quote.id && (
                    <form
                      className="production-quote-inline-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void updateQuote(quote, "REJECT", rejectReason);
                      }}
                    >
                      <label className="production-order-booking-field">
                        <span>Reason for rejection</span>
                        <input
                          onChange={(event) => setRejectReason(event.target.value)}
                          required
                          value={rejectReason}
                        />
                      </label>
                      <button className="production-table-action" disabled={actionQuoteId === quote.id} type="submit">Confirm rejection</button>
                    </form>
                  )}
                  {conversionQuoteId === quote.id && (
                    <form className="production-quote-inline-form" onSubmit={(event) => void convertQuote(event, quote)}>
                      <label className="production-order-booking-field">
                        <span>Customer PO</span>
                        <input
                          maxLength={60}
                          onChange={(event) => setConversionForm((current) => ({ ...current, customerPO: event.target.value }))}
                          required
                          value={conversionForm.customerPO}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Order date</span>
                        <input
                          onChange={(event) => setConversionForm((current) => ({ ...current, orderDate: event.target.value }))}
                          required
                          type="date"
                          value={conversionForm.orderDate}
                        />
                      </label>
                      <label className="production-order-booking-field">
                        <span>Delivery date</span>
                        <input
                          min={conversionForm.orderDate}
                          onChange={(event) => setConversionForm((current) => ({ ...current, deliveryDate: event.target.value }))}
                          required
                          type="date"
                          value={conversionForm.deliveryDate}
                        />
                      </label>
                      <button className="production-table-action" disabled={actionQuoteId === quote.id} type="submit">
                        {actionQuoteId === quote.id ? "Creating orders…" : "Create order jobs"}
                      </button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function ProductionJobSheetOperationSummary({
  schedules,
  emptyMessage,
}: {
  schedules: ProductionDashboardSchedule[];
  emptyMessage: string;
}) {
  if (!schedules.length) {
    return <p className="production-chart-empty">{emptyMessage}</p>;
  }

  return (
    <div className="production-job-sheet-operations">
      {schedules.map((schedule) => (
        <article className="production-job-sheet-operation" key={schedule.id}>
          <div className="production-job-sheet-operation-heading">
            <strong>{schedule.operation}</strong>
            <span className={`production-schedule-status status-${schedule.status.toLowerCase()}`}>
              {schedule.status.replaceAll("_", " ")}
            </span>
          </div>
          <div className="production-printing-details">
            {[
              ["Machine", schedule.machineLabel],
              ["Start", formatScheduleDate(schedule.scheduledStartAt)],
              ["End", formatScheduleDate(schedule.scheduledEndAt)],
              ["Planned quantity", schedule.plannedQty.toLocaleString("en-KE")],
              ["Good quantity", schedule.actualGoodQty.toLocaleString("en-KE")],
              ["Rejected quantity", schedule.actualRejectedQty.toLocaleString("en-KE")],
            ].map(([label, value]) => (
              <div className="production-printing-detail" key={label}>
                <span>{label}</span>
                <strong>{value || "—"}</strong>
              </div>
            ))}
          </div>
          {schedule.notes && <p>{schedule.notes}</p>}
        </article>
      ))}
    </div>
  );
}

function ProductionJobSheetFieldGrid({
  fields,
}: {
  fields: Array<[string, string]>;
}) {
  return (
    <div className="production-job-sheet-fields">
      {fields.map(([label, value]) => (
        <div className="production-job-sheet-field" key={label}>
          <span>{label}</span>
          <strong>{value || "—"}</strong>
        </div>
      ))}
    </div>
  );
}

function ProductionJobSheetArtworkPreviews({
  attachments,
  artworkVersionFormat,
  stationView = false,
}: {
  attachments: ProductionDashboardAttachment[];
  artworkVersionFormat: string;
  stationView?: boolean;
}) {
  if (!attachments.length) {
    return (
      <p className="production-chart-empty">
        No artwork is attached to this job.
      </p>
    );
  }

  return (
    <div className={`production-job-sheet-artwork-previews${stationView ? " production-station-artwork-previews" : ""}`}>
      {attachments.map((attachment, index) => {
        const fileUrl = `/api/production/artwork/${encodeURIComponent(attachment.id)}`;
        const isPdf = attachment.contentType === "application/pdf";
        const canPreviewImage = ["image/jpeg", "image/png", "image/svg+xml"]
          .includes(attachment.contentType);

        return (
          <div className="production-job-sheet-artwork-preview" key={attachment.id}>
            {stationView && (
              <div className="production-station-artwork-heading">
                <strong>{attachment.originalName}</strong>
                <span>{formatProductionArtworkVersion(attachment.version, artworkVersionFormat)}</span>
              </div>
            )}
            {stationView ? (
              <ProductionStationArtworkPreview
                attachment={attachment}
                canPreviewImage={canPreviewImage}
                index={index}
                isPdf={isPdf}
                fileUrl={fileUrl}
              />
            ) : isPdf ? (
              <ProductionArtworkPdfPreview
                downloadUrl={fileUrl}
                src={`${fileUrl}?preview=1`}
              />
            ) : canPreviewImage ? (
              <iframe
                loading="eager"
                referrerPolicy="no-referrer"
                sandbox="allow-scripts"
                src={`${fileUrl}?preview=1`}
                title={`Attached artwork preview ${index + 1}`}
              />
            ) : (
              <p>
                Preview is not available for this file type.{" "}
                <a download href={fileUrl}>Download attached artwork</a>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ProductionStationArtworkPreview({
  attachment,
  canPreviewImage,
  fileUrl,
  index,
  isPdf,
}: {
  attachment: ProductionDashboardAttachment;
  canPreviewImage: boolean;
  fileUrl: string;
  index: number;
  isPdf: boolean;
}) {
  const [zoom, setZoom] = useState(100);
  const previewUrl = `${fileUrl}?preview=1`;
  if (!isPdf && !canPreviewImage) {
    return (
      <p className="production-station-artwork-download">
        Preview is not available for this file type.{" "}
        <a download href={fileUrl}>Download attached artwork</a>
      </p>
    );
  }

  return (
    <div className="production-station-artwork-view">
      <div aria-label="Artwork zoom controls" className="production-station-artwork-controls" role="group">
        <button
          aria-label="Zoom artwork out"
          disabled={zoom <= 50}
          onClick={() => setZoom((current) => Math.max(50, current - 25))}
          type="button"
        >
          −
        </button>
        <span aria-live="polite">{zoom}%</span>
        <button
          aria-label="Zoom artwork in"
          disabled={zoom >= 200}
          onClick={() => setZoom((current) => Math.min(200, current + 25))}
          type="button"
        >
          +
        </button>
        <button
          aria-label="Reset artwork zoom"
          disabled={zoom === 100}
          onClick={() => setZoom(100)}
          type="button"
        >
          Reset
        </button>
      </div>
      {isPdf ? (
        <ProductionArtworkPdfPreview
          downloadUrl={fileUrl}
          fitViewport
          src={previewUrl}
          zoom={zoom}
        />
      ) : (
        <div className="production-station-artwork-image-canvas">
          {/* eslint-disable-next-line @next/next/no-img-element -- private previews use the authenticated API URL directly */}
          <img
            alt={`Artwork preview: ${attachment.originalName}`}
            className="production-station-artwork-image"
            draggable={false}
            loading="eager"
            referrerPolicy="no-referrer"
            src={previewUrl}
            style={{ width: `${zoom}%` }}
            title={`Attached artwork preview ${index + 1}`}
          />
        </div>
      )}
    </div>
  );
}

export default function ProductionDashboard({
  accountName,
  accountContent,
  companyContent,
  companyInvitationsContent,
  accessControlContent,
  isCompanyOwner,
  companyWorkspaceId,
  companyCurrency,
  plateCostPerSquareInch,
  openAccountOnLoad,
  openCompanyOnLoad,
  companyDetailsUpdated,
  companyHrSettingsUpdated,
  productionSettingsUpdated,
  companyInvitationAccepted,
  artworkVersionFormat,
  defaultWarehouseUnitsPerBundle,
  defaultWarehouseBundlesPerPallet,
  openAccessControlOnLoad,
  openStationsOnLoad,
  stationMachineName,
  machineViewerPinVerified,
  canManageMachineViewerPins,
  cartonTypes,
  workspaces,
  jobs,
  originationJobs: originationQueueJobs,
  schedules,
  operationRuns,
  qualityInspections,
  nonconformances,
  qualityMetrics,
  materials,
  suppliers,
  purchaseOrders,
  stockMovements,
  paperReels,
  reelMovements,
  warehousePallets,
  dispatches,
  invoices,
  tooling,
  customers,
  machines,
  maintenancePlans,
  maintenanceTickets,
  stationAnalysisDays,
  stationStoppages,
  stationRunTotals,
  employees,
  rosterShifts,
  leaveRequests,
  safetyTrainings,
  safetyIncidents,
  quotes,
  isAdmin,
  canManageAccess,
  canManagePayroll,
}: Props) {
  const hasDesignerRole = !isAdmin &&
    workspaces.some((workspace) => hasProductionRole(workspace.role, "DESIGNER")) &&
    !workspaces.some((workspace) =>
      hasProductionRole(workspace.role, "PRODUCTION") ||
      hasProductionRole(workspace.role, "ORDER_BOOKER") ||
      canViewProductionPlanning(workspace.role) ||
      canViewProductionDispatch(workspace.role),
    );
  const canAccessDashboardView = (target: DashboardView) => {
    if (target === "company") return isCompanyOwner;
    if (isAdmin) return true;
    if (target === "account") return true;
    if (target === "access-control") return canManageAccess || isCompanyOwner;
    if (hasDesignerRole) {
      return target === "origination" || target === "Origination" || target === "job-sheet";
    }

    const hasProductionRoleCapability = (expected: string) =>
      workspaces.some((workspace) => hasProductionRole(workspace.role, expected));
    const canViewProduction = hasProductionRoleCapability("VIEWER") ||
      hasProductionRoleCapability("PRODUCTION");
    const canManageProduction = hasProductionRoleCapability("PRODUCTION");
    const canBookOrders = hasProductionRoleCapability("ORDER_BOOKER");
    const canViewPlanning = workspaces.some((workspace) =>
      canViewProductionPlanning(workspace.role),
    );
    const canViewDispatch = workspaces.some((workspace) =>
      canViewProductionDispatch(workspace.role),
    );

    if (isProductionReportView(target)) return canManageProduction;
    if (target === "overview" || target === "jobs") {
      return canViewProduction;
    }
    if (target === "autopilot") return canViewPlanning;
    if (target === "job-sheet") {
      return canViewProduction || canBookOrders ||
        hasProductionRoleCapability("DESIGNER") || canViewPlanning || canViewDispatch;
    }
    if (target === "origination" || target === "Origination") {
      return hasProductionRoleCapability("DESIGNER");
    }
    if (target === "Order Booking" || target === "order-detail" ||
      target === "customers" || target === "products") {
      return canBookOrders;
    }
    if (target === "quotes") return canBookOrders || canManageProduction;
    if (target === "planning" || target === "stations") return canViewPlanning;
    if (target === "warehouse" || target === "Dispatch") return canViewDispatch;
    if (target === "hr") return canManageProduction || canManagePayroll;
    if (target === "printing-detail") return canManageProduction;
    return canManageProduction;
  };
  const defaultViewCandidates: DashboardView[] = [
    "overview",
    "origination",
    "Order Booking",
    "planning",
    "warehouse",
    "hr",
    "account",
  ];
  const defaultView =
    defaultViewCandidates.find((candidate) => canAccessDashboardView(candidate)) ??
    "account";
  const requestedInitialView: DashboardView = openAccessControlOnLoad
    ? "access-control"
    : openCompanyOnLoad
      ? "company"
      : openAccountOnLoad
        ? "account"
        : openStationsOnLoad
          ? "stations"
          : defaultView;
  const router = useRouter();
  const companyUpdateToastShown = useRef(false);
  const companyInvitationToastShown = useRef(false);
  useEffect(() => {
    if (!companyDetailsUpdated && !companyHrSettingsUpdated && !productionSettingsUpdated) {
      companyUpdateToastShown.current = false;
      return;
    }
    if (companyUpdateToastShown.current) return;
    companyUpdateToastShown.current = true;
    if (companyDetailsUpdated) notifyToast("Company details updated.");
    if (companyHrSettingsUpdated) notifyToast("Company HR settings updated.");
    if (productionSettingsUpdated) notifyToast("Company production settings updated.");
    router.replace("/production/admin?view=company", { scroll: false });
  }, [companyDetailsUpdated, companyHrSettingsUpdated, productionSettingsUpdated, router]);
  useEffect(() => {
    if (!companyInvitationAccepted) {
      companyInvitationToastShown.current = false;
      return;
    }
    if (companyInvitationToastShown.current) return;
    companyInvitationToastShown.current = true;
    notifyToast("Company invitation accepted.");
    router.replace("/production/admin?view=account", { scroll: false });
  }, [companyInvitationAccepted, router]);
  const [view, setView] = useState<DashboardView>(() =>
    canAccessDashboardView(requestedInitialView) ? requestedInitialView : defaultView,
  );
  const [overviewDashboard, setOverviewDashboard] = useState<"sales" | "production">("sales");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [expandedNavGroup, setExpandedNavGroup] = useState<WorkspaceNavGroup | null>(
    hasDesignerRole ? "production" : "orders",
  );
  const [workspaceFilter, setWorkspaceFilter] = useState("all");
  const [autopilotWorkspaceChoice, setAutopilotWorkspaceChoice] = useState("");
  const [autopilotEnabled, setAutopilotEnabled] = useState(false);
  const [autopilotSupported, setAutopilotSupported] = useState(false);
  const [autopilotLoadedWorkspaceId, setAutopilotLoadedWorkspaceId] = useState("");
  const [autopilotSaving, setAutopilotSaving] = useState(false);
  const [autopilotStatus, setAutopilotStatus] = useState("");
  const [autopilotActionJobId, setAutopilotActionJobId] = useState("");
  const [selectedJob, setSelectedJob] = useState<ProductionDashboardJob | null>(null);
  const [artworkHistoryJob, setArtworkHistoryJob] = useState<ProductionDashboardJob | null>(null);
  const artworkUploadTriggers = useRef(new Map<string, () => void>());
  const registerArtworkUploadTrigger = useCallback((
    jobId: string,
    trigger: (() => void) | null,
  ) => {
    if (trigger) artworkUploadTriggers.current.set(jobId, trigger);
    else artworkUploadTriggers.current.delete(jobId);
  }, []);
  const uploadRevisionFromHistory = useCallback((job: ProductionDashboardJob) => {
    setArtworkHistoryJob(null);
    artworkUploadTriggers.current.get(job.id)?.();
  }, []);
  const [editingOriginationJob, setEditingOriginationJob] = useState<ProductionDashboardJob | null>(null);
  const handledJobDeepLink = useRef("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [jobsSearch, setJobsSearch] = useState("");
  const [jobsWorkflowStageFilter, setJobsWorkflowStageFilter] = useState("all");
  const [jobsDeliveryDateFrom, setJobsDeliveryDateFrom] = useState("");
  const [jobsDeliveryDateTo, setJobsDeliveryDateTo] = useState("");
  const [printingData, setPrintingData] = useState<Record<string, unknown> | null>(null);
  const [jobSheetData, setJobSheetData] = useState<Record<string, unknown> | null>(null);
  const [jobSheetAttachments, setJobSheetAttachments] = useState<ProductionDashboardAttachment[]>([]);
  const [jobSheetLoading, setJobSheetLoading] = useState(false);
  const [jobSheetError, setJobSheetError] = useState("");
  const [jobSheetShareStatus, setJobSheetShareStatus] = useState("");
  const [isSchedulingCorrugator, setIsSchedulingCorrugator] = useState(false);
  const [printingAttachments, setPrintingAttachments] = useState<ProductionDashboardAttachment[]>([]);
  const [printingLoading, setPrintingLoading] = useState(false);
  const [isBookingOrder, setIsBookingOrder] = useState(false);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<ProductionDashboardCustomer | null>(null);
  const [productCreationStatus, setProductCreationStatus] = useState("");
  const [customerCreationStatus, setCustomerCreationStatus] = useState("");
  const [customerStatusActionId, setCustomerStatusActionId] = useState<string | null>(null);
  const [isRefreshing, startRefresh] = useTransition();
  const toggleCustomerActive = async (customer: ProductionDashboardCustomer) => {
    const active = !customer.active;
    setCustomerCreationStatus("");
    setCustomerStatusActionId(customer.id);
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(customer.workspaceId)}/customers/${encodeURIComponent(customer.id)}`,
        { method: "PATCH", body: JSON.stringify({ active }) },
      );
      if (!isProductionDashboardCustomer(result.customer)) {
        throw new Error("The server returned invalid customer details.");
      }
      setCustomerCreationStatus(`${customer.name} ${active ? "activated" : "deactivated"}.`);
      router.refresh();
    } catch (error) {
      setCustomerCreationStatus(
        `Could not update customer status: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      setCustomerStatusActionId(null);
    }
  };
  const visibleJobs = useMemo(
    () => workspaceFilter === "all"
      ? jobs
      : jobs.filter((job) => job.workspaceId === workspaceFilter),
    [jobs, workspaceFilter],
  );
  const jobsScheduledForProduction = new Set(
    schedules
      .filter((schedule) => schedule.operation === "Corrugating" || schedule.operation === "Printing")
      .map((schedule) => schedule.jobId),
  );
  const allJobs = visibleJobs.filter((job) =>
    job.workflowStage !== "Order Booking" || jobsScheduledForProduction.has(job.id),
  );
  const productionWorkspaceIds = useMemo(
    () => new Set(isAdmin
      ? workspaces.map((workspace) => workspace.id)
      : workspaces.filter((workspace) => hasProductionRole(workspace.role, "PRODUCTION"))
        .map((workspace) => workspace.id)),
    [isAdmin, workspaces],
  );
  const planningWorkspaceIds = useMemo(
    () => new Set(isAdmin
      ? workspaces.map((workspace) => workspace.id)
      : workspaces.filter((workspace) => canViewProductionPlanning(workspace.role))
        .map((workspace) => workspace.id)),
    [isAdmin, workspaces],
  );
  const stationWorkspaceIds = useMemo(
    () => new Set(Array.from(planningWorkspaceIds).filter((workspaceId) =>
      workspaceFilter === "all" || workspaceId === workspaceFilter,
    )),
    [planningWorkspaceIds, workspaceFilter],
  );
  const stationMachines = useMemo(
    () => machines.filter((machine) => stationWorkspaceIds.has(machine.workspaceId)),
    [machines, stationWorkspaceIds],
  );
  const stationMachineIds = useMemo(
    () => new Set(stationMachines.map((machine) => machine.id)),
    [stationMachines],
  );
  const stationSchedules = useMemo(
    () => schedules.filter((schedule) => stationWorkspaceIds.has(schedule.workspaceId)),
    [schedules, stationWorkspaceIds],
  );
  const stationStoppageRecords = useMemo(
    () => stationStoppages.filter((ticket) => stationMachineIds.has(ticket.machineId)),
    [stationMachineIds, stationStoppages],
  );
  const dispatchWorkspaceIds = useMemo(
    () => new Set(isAdmin
      ? workspaces.map((workspace) => workspace.id)
      : workspaces.filter((workspace) => canViewProductionDispatch(workspace.role))
        .map((workspace) => workspace.id)),
    [isAdmin, workspaces],
  );
  const orderBookingOrganizations = useMemo(
    () => isAdmin
      ? workspaces
      : workspaces.filter((workspace) =>
        hasProductionRole(workspace.role, "ORDER_BOOKER"),
      ),
    [isAdmin, workspaces],
  );
  const quoteOrganizations = useMemo(
    () => isAdmin
      ? workspaces
      : workspaces.filter((workspace) =>
        hasProductionRole(workspace.role, "ORDER_BOOKER") ||
        hasProductionRole(workspace.role, "PRODUCTION"),
      ),
    [isAdmin, workspaces],
  );
  const navigateTo = (nextView: DashboardView) => {
    if (!canAccessDashboardView(nextView)) return;
    setView(nextView);
    setIsMobileMenuOpen(false);
    const group = WORKSPACE_ITEMS.find((item) => item.id === nextView)?.group;
    if (group) setExpandedNavGroup(group);
  };
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenuOpen]);
  const canBookOrders = !hasDesignerRole && orderBookingOrganizations.some(
    (workspace) => workspaceFilter === "all" || workspace.id === workspaceFilter,
  );
  const defaultOrderBookingWorkspaceId =
    orderBookingOrganizations.find((workspace) => workspace.id === workspaceFilter)?.id ??
    orderBookingOrganizations[0]?.id ??
    "";
  const defaultQuoteWorkspaceId =
    quoteOrganizations.find((workspace) => workspace.id === workspaceFilter)?.id ??
    quoteOrganizations[0]?.id ??
    "";
  const productOrganizations = workspaceFilter === "all"
    ? orderBookingOrganizations
    : orderBookingOrganizations.filter((workspace) => workspace.id === workspaceFilter);
  const originationJobs = useMemo(
    () => originationQueueJobs.filter((job) =>
      workspaceFilter === "all" || job.workspaceId === workspaceFilter,
    ),
    [originationQueueJobs, workspaceFilter],
  );
  const filteredOriginationJobs = useMemo(
    () => filterProductionDashboardJobs(
      originationJobs,
      jobsSearch,
      jobsWorkflowStageFilter,
    ),
    [originationJobs, jobsSearch, jobsWorkflowStageFilter],
  );
  const filteredAllJobs = useMemo(
    () => filterProductionDashboardJobs(allJobs, jobsSearch, jobsWorkflowStageFilter),
    [allJobs, jobsSearch, jobsWorkflowStageFilter],
  );
  const filteredOrderBookings = useMemo(
    () => filterProductionDashboardJobs(
      visibleJobs,
      jobsSearch,
      jobsWorkflowStageFilter,
      jobsDeliveryDateFrom,
      jobsDeliveryDateTo,
    ),
    [visibleJobs, jobsSearch, jobsWorkflowStageFilter, jobsDeliveryDateFrom, jobsDeliveryDateTo],
  );
  const workspaceFilterOptions = useMemo(() => {
    if (!hasDesignerRole) {
      return workspaces.map(({ id, name }) => ({ id, name }));
    }

    const options = new Map<string, { id: string; name: string }>();
    for (const job of originationQueueJobs) {
      options.set(job.workspaceId, {
        id: job.workspaceId,
        name: job.workspaceName,
      });
    }
    return Array.from(options.values()).sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }, [hasDesignerRole, workspaces, originationQueueJobs]);
  const hasActiveJobsFilter = Boolean(
    jobsSearch.trim() ||
    jobsWorkflowStageFilter !== "all" ||
    jobsDeliveryDateFrom ||
    jobsDeliveryDateTo ||
    workspaceFilter !== "all",
  );
  const canManageJobs = isAdmin || workspaces.some(
    (workspace) => hasProductionRole(workspace.role, "PRODUCTION") &&
      (workspaceFilter === "all" || workspace.id === workspaceFilter),
  );
  const canEditPlanning = isAdmin || workspaces.some(
    (workspace) => canEditProductionPlanning(workspace.role) &&
      (workspaceFilter === "all" || workspace.id === workspaceFilter),
  );
  const canEditDispatch = isAdmin || workspaces.some(
    (workspace) => canEditProductionDispatch(workspace.role) &&
      (workspaceFilter === "all" || workspace.id === workspaceFilter),
  );
  const visibleWorkspaceItems = WORKSPACE_ITEMS.filter((item) =>
    canAccessDashboardView(item.id),
  );
  const planningWorkspaceId =
    workspaces.find((workspace) =>
      canViewProductionPlanning(workspace.role) &&
      (workspaceFilter === "all" || workspace.id === workspaceFilter),
    )?.id ??
    workspaces.find((workspace) =>
      canViewProductionPlanning(workspace.role),
    )?.id ??
    "";
  const autopilotWorkspaceId = autopilotWorkspaceChoice && workspaces.some((workspace) =>
    workspace.id === autopilotWorkspaceChoice && canViewProductionPlanning(workspace.role),
  ) ? autopilotWorkspaceChoice : planningWorkspaceId;
  const autopilotLoading = Boolean(autopilotWorkspaceId) &&
    autopilotLoadedWorkspaceId !== autopilotWorkspaceId;
  const canEditAutopilot = isAdmin || workspaces.some((workspace) =>
    workspace.id === autopilotWorkspaceId &&
    (canEditProductionPlanning(workspace.role) || hasProductionRole(workspace.role, "PRODUCTION")),
  );
  const canEditAutopilotWorkspace = (workspaceId: string) => isAdmin || workspaces.some((workspace) =>
    workspace.id === workspaceId &&
    (canEditProductionPlanning(workspace.role) || hasProductionRole(workspace.role, "PRODUCTION")),
  );
  useEffect(() => {
    if (!autopilotWorkspaceId) return;
    let active = true;
    void requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(autopilotWorkspaceId)}/autopilot`,
      { method: "GET" },
    ).then((result) => {
      if (!active) return;
      setAutopilotSupported(result.supported === true);
      setAutopilotEnabled(result.enabled === true);
      setAutopilotLoadedWorkspaceId(autopilotWorkspaceId);
      setAutopilotStatus("");
    }).catch((error) => {
      if (!active) return;
      setAutopilotStatus(error instanceof Error ? error.message : String(error));
      setAutopilotSupported(false);
      setAutopilotLoadedWorkspaceId(autopilotWorkspaceId);
    });
    return () => { active = false; };
  }, [autopilotWorkspaceId]);
  const setProductionAutopilot = async (enabled: boolean) => {
    if (!autopilotWorkspaceId || !canEditAutopilot) return;
    setAutopilotSaving(true);
    setAutopilotStatus("");
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(autopilotWorkspaceId)}/autopilot`,
        { method: "PATCH", body: JSON.stringify({ enabled }) },
      );
      setAutopilotEnabled(result.enabled === true);
      const plannedOrders = typeof result.plannedOrders === "number" ? result.plannedOrders : 0;
      const processingPending = result.planProcessingPending === true;
      notifyToast(enabled
        ? processingPending
          ? "Autopilot enabled; pending orders will be picked up on the next order intake."
          : `Autopilot enabled${plannedOrders ? `; ${plannedOrders} existing orders planned` : ""}.`
        : "Autopilot paused.");
      if (plannedOrders) router.refresh();
    } catch (error) {
      setAutopilotStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setAutopilotSaving(false);
    }
  };
  const runAutopilotPlanAction = async (job: ProductionDashboardJob, action: "refresh" | "commit") => {
    setAutopilotActionJobId(job.id);
    setAutopilotStatus("");
    try {
      const result = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(job.workspaceId)}/autopilot/jobs/${encodeURIComponent(job.id)}`,
        { method: action === "commit" ? "PATCH" : "POST" },
      );
      notifyToast(action === "commit" ? "Production plan committed; job moved to Origination." : "Plan preview refreshed.");
      if (result.committed === true || result.refreshed === true) router.refresh();
    } catch (error) {
      setAutopilotStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setAutopilotActionJobId("");
    }
  };
  const dispatchWorkspaceId =
    workspaces.find((workspace) =>
      canViewProductionDispatch(workspace.role) &&
      (workspaceFilter === "all" || workspace.id === workspaceFilter),
    )?.id ??
    workspaces.find((workspace) => canViewProductionDispatch(workspace.role))?.id ??
    "";
  const jobsForWorkflowStage = (stage: ProductionWorkflowStage) => {
    if (stage === "Board Production") {
      return visibleJobs.filter((job) =>
        !job.flag &&
        job.workflowStage === stage &&
        !jobsScheduledForProduction.has(job.id),
      );
    }
    if (stage === "Printing") {
      return visibleJobs.filter((job) =>
        !job.flag &&
        schedules.some((schedule) =>
          schedule.jobId === job.id &&
          schedule.operation === "Printing" &&
          schedule.status !== "COMPLETED",
        ),
      );
    }
    return visibleJobs.filter((job) =>
      (stage === "Origination" || !job.flag) &&
      job.workflowStage === stage,
    );
  };
  const boardProductionJobs = jobsForWorkflowStage("Board Production");
  const printingJobs = jobsForWorkflowStage("Printing");
  const printingSchedulesByJobId = new Map<string, ProductionDashboardSchedule[]>();
  for (const schedule of schedules) {
    if (schedule.operation !== "Printing") continue;
    const jobSchedules = printingSchedulesByJobId.get(schedule.jobId) ?? [];
    jobSchedules.push(schedule);
    printingSchedulesByJobId.set(schedule.jobId, jobSchedules);
  }
  const printingMachineForJob = (job: ProductionDashboardJob) => {
    const jobSchedules = printingSchedulesByJobId.get(job.id) ?? [];
    const machineLabels = Array.from(new Set(
      jobSchedules
        .filter((schedule) => schedule.machineId)
        .map((schedule) => schedule.machineLabel)
        .filter(Boolean),
    ));
    if (machineLabels.length) return machineLabels.join(", ");
    return jobSchedules.length ? "Machine not assigned" : "Not scheduled";
  };
  const stageCounts = PRODUCTION_WORKFLOW_STAGES.map((stage) => ({
    stage,
    count: jobsForWorkflowStage(stage).length,
  }));
  const stageOrderUnits = PRODUCTION_WORKFLOW_STAGES.map((stage) => ({
    stage,
    units: visibleJobs
      .filter((job) => job.workflowStage === stage)
      .reduce((total, job) => total + (job.orderQty ?? 0), 0),
  }));
  const maxStageOrderUnits = Math.max(1, ...stageOrderUnits.map(({ units }) => units));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = dateKey(today);
  const weekEnd = new Date(today);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekEndKey = dateKey(weekEnd);
  const overdueJobs = visibleJobs.filter(
    (job) =>
      isValidDateKey(job.deliveryDate) &&
      job.deliveryDate < todayKey,
  );
  const autopilotOperationByStage: Partial<Record<ProductionWorkflowStage, string>> = {
    "Order Booking": "Corrugating",
    Origination: "Corrugating",
    "Paper Booking": "Corrugating",
    "Board Production": "Printing",
    Printing: "Die Cutting",
    Dispatch: "Packing",
  };
  const autopilotSignals = visibleJobs
    .filter((job) => planningWorkspaceIds.has(job.workspaceId))
    .map((job) => {
      const daysUntilDelivery = isValidDateKey(job.deliveryDate)
        ? Math.ceil((new Date(`${job.deliveryDate}T00:00:00`).getTime() - today.getTime()) / 86_400_000)
        : null;
      const suggestedOperation = autopilotOperationByStage[job.workflowStage] ?? "Quality Control";
      const schedule = schedules.find((item) =>
        item.jobId === job.id && item.operation === suggestedOperation && item.status !== "COMPLETED",
      );
      const reason = job.flag
        ? `Blocked: ${job.flag.reason}`
        : daysUntilDelivery === null
          ? "Delivery date is missing"
          : daysUntilDelivery < 0
            ? `Overdue by ${Math.abs(daysUntilDelivery)} day${Math.abs(daysUntilDelivery) === 1 ? "" : "s"}`
            : daysUntilDelivery <= 3
              ? `Due in ${daysUntilDelivery === 0 ? "less than a day" : `${daysUntilDelivery} day${daysUntilDelivery === 1 ? "" : "s"}`}`
              : !schedule
                ? `No ${suggestedOperation.toLowerCase()} schedule`
                : "On plan";
      const priority = job.priority.trim().toLowerCase();
      const priorityScore = priority.includes("urgent") ? 25 : priority.includes("high") ? 15 : 0;
      const score = (job.flag ? 100 : 0) + priorityScore +
        (daysUntilDelivery === null ? 20 : Math.max(0, 30 - daysUntilDelivery));
      return { job, daysUntilDelivery, suggestedOperation, schedule, reason, score };
    })
    .filter((item) => item.reason !== "On plan")
    .sort((left, right) => right.score - left.score);
  const autopilotJobs = autopilotSignals.slice(0, 12);
  const autopilotBlockedCount = autopilotSignals.filter((item) => item.job.flag).length;
  const autopilotUrgentCount = autopilotSignals.filter((item) =>
    item.daysUntilDelivery !== null && item.daysUntilDelivery <= 3,
  ).length;
  const autopilotPlans = visibleJobs.filter((job) => job.autopilotPlan);
  const dueThisWeek = visibleJobs.filter(
    (job) =>
      isValidDateKey(job.deliveryDate) &&
      job.deliveryDate >= todayKey &&
      job.deliveryDate <= weekEndKey,
  );
  const orderUnits = visibleJobs.reduce((total, job) => total + (job.orderQty ?? 0), 0);
  const selectedCorrugatorSchedule = selectedJob
    ? schedules.find((schedule) =>
      schedule.jobId === selectedJob.id && schedule.operation === "Corrugating",
    ) ?? null
    : null;
  const selectedCorrugatorBalance = selectedJob
    ? getProductionOperationBalance(
      selectedJob.orderQty,
      selectedCorrugatorSchedule?.actualGoodQty ?? 0,
    )
    : null;
  const canRescheduleCorrugator =
    selectedCorrugatorSchedule?.status === "COMPLETED" &&
    selectedCorrugatorBalance !== null &&
    selectedCorrugatorBalance > 0;
  const jobSheetSchedules = selectedJob
    ? schedules
      .filter((schedule) => schedule.jobId === selectedJob.id)
      .sort((left, right) => left.scheduledStartAt.localeCompare(right.scheduledStartAt))
    : [];
  const schedulesForOperations = (operations: ProductionOperation[]) =>
    jobSheetSchedules.filter((schedule) => operations.includes(schedule.operation));
  const jobSheetBoardSchedules = schedulesForOperations(["Corrugating"]);
  const jobSheetPrintingSchedules = schedulesForOperations(["Printing"]);
  const plannedPrintingMachines = Array.from(new Set(
    jobSheetPrintingSchedules
      .filter((schedule) => schedule.machineId)
      .map((schedule) => schedule.machineLabel)
      .filter(Boolean),
  ));
  const printingMachineStatus = plannedPrintingMachines.length
    ? plannedPrintingMachines.join(", ")
    : jobSheetPrintingSchedules.length
      ? "Machine not assigned"
      : "Not scheduled";
  const jobSheetConvertingSchedules = schedulesForOperations([
    "Die Cutting",
    "Folder Gluing",
    "Stitching",
  ]);
  const jobSheetQualitySchedules = schedulesForOperations(["Quality Control"]);
  const jobSheetPackingSchedules = schedulesForOperations(["Packing"]);
  const jobSheetScheduleIds = new Set(jobSheetSchedules.map((schedule) => schedule.id));
  const jobSheetRuns = operationRuns
    .filter((run) => jobSheetScheduleIds.has(run.scheduleId))
    .sort((left, right) => left.recordedAt.localeCompare(right.recordedAt));
  const jobSheetInspections = selectedJob
    ? qualityInspections.filter((inspection) => inspection.jobId === selectedJob.id)
    : [];
  const jobSheetNonconformances = selectedJob
    ? nonconformances.filter((nonconformance) => nonconformance.jobNo === selectedJob.jobNo)
    : [];
  const jobSheetPallets = selectedJob
    ? warehousePallets.filter((pallet) => pallet.jobId === selectedJob.id)
    : [];
  const jobSheetStockMovements = selectedJob
    ? stockMovements.filter((movement) => movement.jobId === selectedJob.id)
    : [];
  const jobSheetReelMovements = selectedJob
    ? reelMovements.filter((movement) => movement.jobId === selectedJob.id)
    : [];
  const jobSheetDispatches = selectedJob
    ? dispatches
      .filter((dispatch) => dispatch.jobId === selectedJob.id)
      .sort((left, right) => left.dispatchedAt.localeCompare(right.dispatchedAt))
    : [];
  const jobSheetSectionDetails: Record<
    "board" | "printing" | "converting" | "quality" | "packing" | "dispatch",
    Array<[string, string]>
  > = {
    board: [],
    printing: [],
    converting: [],
    quality: [],
    packing: [],
    dispatch: [],
  };
  const jobSheetAdditionalDetails: Array<[string, string]> = [];
  for (const [key, value] of Object.entries(jobSheetData ?? {})) {
    const formattedValue = key === "printing"
      ? normalizeJobPrintStatus(value)
      : formatJobSheetValue(value);
    if (
      JOB_SHEET_CORE_FIELDS.has(key) ||
      key === "instructions" ||
      key === "specialInstructions" ||
      !formattedValue
    ) continue;
    const section = JOB_SHEET_FIELD_SECTIONS[key];
    const detail: [string, string] = [formatJobSheetFieldLabel(key), formattedValue];
    if (section) jobSheetSectionDetails[section].push(detail);
    else jobSheetAdditionalDetails.push(detail);
  }
  const jobSheetValue = (key: string) => key === "printing"
    ? normalizeJobPrintStatus(jobSheetData?.[key])
    : formatJobSheetValue(jobSheetData?.[key]);
  const jobSheetJobDetails: Array<[string, string]> = [
    ["Customer", selectedJob?.customer ?? ""],
    ["Job name", selectedJob?.jobName ?? ""],
    ["Customer PO no.", jobSheetValue("customerPO")],
    ["Order date", jobSheetValue("orderDate")],
    ["Delivery date", selectedJob?.deliveryDate ? formatDate(selectedJob.deliveryDate) : jobSheetValue("deliveryDate")],
    ["Priority", selectedJob?.priority ?? ""],
  ];
  const jobSheetBoxDetails: Array<[string, string]> = [
    ["Box type", jobSheetValue("boxType") || selectedJob?.cartonSpec || ""],
    ["Size (OD) L x W x H", selectedJob?.size ?? ""],
    ["Plies / flute", jobSheetValue("pliesFlute") || [jobSheetValue("plies"), jobSheetValue("flute")].filter(Boolean).join(", ")],
    ["Glue flap / slot width", [jobSheetValue("glueFlap"), jobSheetValue("slotWidth")].filter(Boolean).join(" / ")],
    ["Joint", jobSheetValue("jointType")],
  ];
  const jobSheetBoardSpecificationDetails: Array<[string, string]> = [
    ["Top liner", jobSheetValue("topLiner")],
    ["Medium (fluting)", jobSheetValue("medium")],
    ["Bottom liner", jobSheetValue("bottomLiner")],
    ["Nominal board weight", jobSheetValue("boardGsm")],
    ["Moisture content", jobSheetValue("moistureContent")],
    ["Board supplier / batch", jobSheetValue("boardSupplierBatch")],
  ];
  const jobSheetBoardCuttingDetails: Array<[string, string]> = [
    ["Board length (cut-off)", jobSheetValue("boardLength")],
    ["Board width", jobSheetValue("boardWidth")],
    ["Creasing dimension", jobSheetValue("creasingDimension")],
    ["Reel width / ups", jobSheetValue("reelWidthUps")],
    ["Trim", jobSheetValue("trim")],
    ["Grain / flute direction", jobSheetValue("grainDirection")],
    ["B/W add", jobSheetValue("bwadd")],
  ];
  const jobSheetBoardKnownLabels = new Set([
    "Top liner",
    "Medium",
    "Bottom liner",
    "Nominal board weight",
    "B/W add",
  ]);
  const jobSheetBoardAdditionalDetails = jobSheetSectionDetails.board.filter(
    ([label]) => !jobSheetBoardKnownLabels.has(label),
  );
  const jobSheetQuantityDetails: Array<[string, string]> = [
    ["Order quantity", selectedJob?.orderQty?.toLocaleString("en-KE") ?? ""],
    ["Production quantity", jobSheetValue("productionQty")],
    ["Reel run length (approx.)", jobSheetValue("reelRunLength")],
    ["Spoilage allowance", jobSheetValue("spoilageAllowance")],
    ["Cuts to run", jobSheetValue("cutsToRun")],
    ["Board area (approx.)", jobSheetValue("boardArea")],
  ];
  const jobSheetDetails = [
    ...jobSheetJobDetails,
    ...jobSheetBoxDetails,
    ...jobSheetBoardSpecificationDetails,
    ...jobSheetBoardCuttingDetails,
    ...jobSheetQuantityDetails,
    ...Object.values(jobSheetSectionDetails).flat(),
    ...jobSheetAdditionalDetails,
  ].filter(([, value]) => Boolean(value));
  const barMax = Math.max(1, ...stageCounts.map(({ count }) => count));
  const deliveryDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() + index);
    const key = dateKey(date);
    return {
      key,
      label: new Intl.DateTimeFormat("en", { weekday: "short" }).format(date),
      count: visibleJobs.filter((job) => job.deliveryDate === key).length,
    };
  });
  const deliveryMax = Math.max(1, ...deliveryDays.map(({ count }) => count));
  const selectedReportNavItem = PRODUCTION_REPORT_NAV_ITEMS.find((item) => item.id === view);
  const pageTitle =
    view === "access-control" ? "Roles and permissions"
      : view === "company" ? "Manage company"
      : view === "account" ? "Account"
      : view === "overview"
        ? overviewDashboard === "production"
          ? "Machine Performance"
          : "Sales and Production"
      : view === "jobs" ? "All production jobs"
        : view === "autopilot" ? "Production Autopilot"
        : isProductionReportView(view) ? selectedReportNavItem?.label ?? "Reports"
        : view === "customers" ? "Customers"
        : view === "products" ? "Products"
        : view === "order-detail" ? "Order details"
        : view === "job-sheet" ? "Production job sheet"
        : view === "printing-detail" ? "Printing job"
        : view === "origination" ? "Origination"
          : view === "quotes" ? "Costing & quotes"
            : view === "reels" ? "Paper reel traceability"
              : view === "warehouse" ? "Warehouse & dispatch"
            : view === "invoicing" ? "Invoicing & collections"
            : view === "credit-notes" ? "Credit notes"
            : view === "debit-notes" ? "Debit notes"
            : view === "tooling" ? "Tooling management"
              : view === "maintenance" ? "Maintenance (CMMS)"
                : view === "hr" ? "HR & safety"
          : view === "planning" ? "Production planning & scheduling"
            : view === "stations" ? stationMachineName ? "Machine station viewer" : "Machine performance"
            : view === "execution" ? "Shop floor execution"
            : view === "quality" ? "Quality management"
            : view === "procurement" ? "Procurement"
              : view === "inventory" ? "Inventory & WIP"
          : view;
  const pageDescription =
    view === "access-control"
      ? "Manage global roles, permissions, and user access."
      : view === "company"
      ? "Manage company settings, members, and team access."
      : view === "account"
      ? "Manage your profile, company workspace, and Premium plan."
      : view === "overview"
      ? overviewDashboard === "production"
        ? "Machine output, plan attainment, and downtime across selected workspaces."
        : "Live snapshot of customer orders and work across selected workspaces."
      : view === "autopilot"
        ? "A live production scan that ranks delivery risks and points planners to the next action. Recommendations stay under your control."
      : view === "jobs"
        ? "Track and open jobs across your production workspaces."
        : isProductionReportView(view)
          ? `View and download the ${selectedReportNavItem?.label.toLowerCase() ?? "selected"} report.`
        : view === "customers"
          ? "Manage customer accounts and contact details."
          : view === "products"
            ? "Manage product specifications and customer-linked carton items."
            : view === "order-detail"
              ? "Review the booked customer order and its product and delivery details."
        : view === "job-sheet"
          ? "View production job-sheet details without opening an embedded page."
        : view === "printing-detail"
          ? "Printing details and artwork for the selected job."
          : view === "origination"
            ? "Review Origination jobs across workspaces, update print details, and attach artwork."
            : view === "quotes"
              ? "Cost carton products, manage quotation approvals, and convert approved quotes into orders."
              : view === "planning"
                ? STAGE_DETAILS.planning
                : view === "stations"
                  ? stationMachineName
                    ? "Use the station queue to open scheduled jobs."
                    : STAGE_DETAILS.stations
                : view === "execution"
                  ? STAGE_DETAILS.execution
                  : view === "quality"
                    ? STAGE_DETAILS.quality
                    : view === "Printing"
                      ? STAGE_DETAILS.Printing
                      : view === "procurement"
                        ? STAGE_DETAILS.procurement
                        : view === "inventory"
                          ? STAGE_DETAILS.inventory
                          : view === "reels"
                            ? STAGE_DETAILS.reels
                            : view === "warehouse"
                              ? STAGE_DETAILS.warehouse
                              : view === "invoicing"
                                ? STAGE_DETAILS.invoicing
                                : view === "credit-notes"
                                  ? "Review issued credit notes and apply new credits to outstanding customer invoices."
                                  : view === "debit-notes"
                                    ? "Review issued debit notes and add charges to customer invoice balances."
                                : view === "tooling"
                                  ? STAGE_DETAILS.tooling
                                  : view === "maintenance"
                                    ? STAGE_DETAILS.maintenance
                                    : view === "hr"
                                      ? STAGE_DETAILS.hr
                                      : view in STAGE_DETAILS
                                        ? STAGE_DETAILS[view as ProductionWorkflowStage]
                                        : "";

  const openJob = useCallback((job: ProductionDashboardJob) => {
    setSelectedJob(job);
    setIsSchedulingCorrugator(false);
    setJobSheetError("");
    setJobSheetShareStatus("");
    if (view === "Printing") {
      setView("printing-detail");
      setPrintingLoading(true);
      setPrintingData(null);
      setPrintingAttachments([]);
      void Promise.all([
        fetch(`/api/production/jobs/${encodeURIComponent(job.id)}`, { cache: "no-store" })
          .then(async (response) => {
            if (!response.ok) throw new Error("Could not load printing job.");
            return response.json();
          }),
        fetch(`/api/production/jobs/${encodeURIComponent(job.id)}/artwork`, { cache: "no-store" })
          .then(async (response) => {
            if (!response.ok) throw new Error("Could not load artwork.");
            return response.json();
          }),
      ]).then(([jobResult, artworkResult]) => {
        const data = jobResult.job?.data;
        setPrintingData(data && typeof data === "object" && !Array.isArray(data)
          ? data as Record<string, unknown>
          : {});
        setPrintingAttachments(Array.isArray(artworkResult.attachments)
          ? artworkResult.attachments
          : []);
      }).catch(() => {
        setPrintingData({});
        setPrintingAttachments([]);
      }).finally(() => setPrintingLoading(false));
    } else {
      const isOrderBooking = view === "Order Booking";
      setView(isOrderBooking ? "order-detail" : "job-sheet");
      setJobSheetLoading(true);
      setJobSheetData(null);
      setJobSheetAttachments([]);
      setJobSheetError("");
      const jobRequest = fetch(`/api/production/jobs/${encodeURIComponent(job.id)}`, { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error(isOrderBooking ? "Could not load order details." : "Could not load job sheet.");
          return response.json();
        });
      const artworkRequest = isOrderBooking
        ? Promise.resolve(null)
        : fetch(`/api/production/jobs/${encodeURIComponent(job.id)}/artwork`, { cache: "no-store" })
          .then(async (response) => {
            if (!response.ok) throw new Error("Could not load job-sheet artwork.");
            return response.json();
          });
      void Promise.all([jobRequest, artworkRequest])
        .then(([result, artworkResult]) => {
          const data = result.job?.data;
          const jobDetails = data && typeof data === "object" && !Array.isArray(data)
            ? data as Record<string, unknown>
            : {};
          setJobSheetData({ ...jobDetails, workflowStage: job.workflowStage });
          setJobSheetAttachments(
            artworkResult && Array.isArray(artworkResult.attachments)
              ? artworkResult.attachments
              : [],
          );
        })
        .catch((error) => {
          setJobSheetData(null);
          setJobSheetAttachments([]);
          setJobSheetError(error instanceof Error ? error.message : "Could not load job details.");
        })
        .finally(() => setJobSheetLoading(false));
    }
  }, [view]);
  const openJobRef = useRef(openJob);
  useEffect(() => {
    openJobRef.current = openJob;
  }, [openJob]);
  useEffect(() => {
    const url = new URL(window.location.href);
    const jobId = url.searchParams.get("jobId");
    if (!jobId || handledJobDeepLink.current === jobId) return;
    const job = [...jobs, ...originationQueueJobs].find((entry) => entry.id === jobId);
    if (!job) return;
    handledJobDeepLink.current = jobId;
    openJobRef.current(job);
    url.searchParams.delete("jobId");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [jobs, originationQueueJobs]);

  const printJobSheet = () => {
    document.body.dataset.printTarget = "job-sheet";
    window.addEventListener(
      "afterprint",
      () => {
        delete document.body.dataset.printTarget;
      },
      { once: true },
    );
    window.print();
  };

  const shareJobSheet = async () => {
    if (!selectedJob) return;
    const lines = [
      `JOB SHEET: ${selectedJob.jobNo || selectedJob.jobName}`,
      ...jobSheetDetails.map(([label, value]) => `${label}: ${value}`),
    ];

    if (jobSheetSchedules.length) {
      lines.push("", "PRODUCTION SCHEDULES");
      for (const schedule of jobSheetSchedules) {
        lines.push(
          `${schedule.operation} — ${schedule.machineLabel}`,
          `Status: ${schedule.status.replaceAll("_", " ")} | Planned: ${schedule.plannedQty.toLocaleString("en-KE")} | Good: ${schedule.actualGoodQty.toLocaleString("en-KE")} | Rejected: ${schedule.actualRejectedQty.toLocaleString("en-KE")}`,
          `Start: ${formatScheduleDate(schedule.scheduledStartAt)} | End: ${formatScheduleDate(schedule.scheduledEndAt)}`,
          `Notes: ${schedule.notes || "—"}`,
        );
        for (const run of jobSheetRuns.filter((entry) => entry.scheduleId === schedule.id)) {
          lines.push(
            `Run ${new Date(run.recordedAt).toLocaleString("en-KE")} by ${run.recordedByName}: Good ${run.goodQty.toLocaleString("en-KE")}, rejected ${run.rejectedQty.toLocaleString("en-KE")}${run.notes ? ` — ${run.notes}` : ""}`,
          );
        }
      }
    }

    if (jobSheetInspections.length) {
      lines.push("", "QUALITY INSPECTIONS");
      for (const inspection of jobSheetInspections) {
        lines.push(
          `${inspection.inspectionNo}: ${inspection.result} | ${inspection.inspectionType} | ${inspection.operation || "General"}`,
          `Sample: ${inspection.sampleQty.toLocaleString("en-KE")} | Rejected: ${inspection.rejectedQty.toLocaleString("en-KE")} | Inspector: ${inspection.inspectorName} | ${new Date(inspection.inspectedAt).toLocaleString("en-KE")}`,
          `Checks: ${formatJobSheetValue(inspection.checks) || "—"} | Notes: ${inspection.notes || "—"}`,
        );
      }
    }

    if (jobSheetNonconformances.length) {
      lines.push("", "NONCONFORMANCES");
      for (const nonconformance of jobSheetNonconformances) {
        lines.push(
          `${nonconformance.ncrNo}: ${nonconformance.status} | ${nonconformance.severity} | Affected qty: ${nonconformance.affectedQty.toLocaleString("en-KE")}`,
          `Description: ${nonconformance.description}`,
          `Disposition: ${nonconformance.disposition} | Root cause: ${nonconformance.rootCause || "—"} | Corrective action: ${nonconformance.correctiveAction || "—"}`,
          `Resolution: ${nonconformance.resolutionNotes || "—"}`,
        );
      }
    }

    if (jobSheetPallets.length) {
      lines.push("", "WAREHOUSE PALLETS");
      for (const pallet of jobSheetPallets) {
        lines.push(
          `${pallet.palletNo}: Received ${pallet.quantityReceived.toLocaleString("en-KE")} | Available ${pallet.quantityAvailable.toLocaleString("en-KE")} | Location ${pallet.location || "—"} | ${new Date(pallet.receivedAt).toLocaleString("en-KE")}`,
          `Notes: ${pallet.notes || "—"}`,
        );
      }
    }

    if (jobSheetStockMovements.length) {
      lines.push("", "MATERIAL MOVEMENTS");
      for (const movement of jobSheetStockMovements) {
        lines.push(
          `${movement.type}: ${movement.material.code} ${movement.material.name} · ${movement.quantity} ${movement.material.unit} · ${new Date(movement.createdAt).toLocaleString("en-KE")}`,
          `Reference: ${movement.reference || "—"} | Notes: ${movement.notes || "—"}`,
        );
      }
    }

    if (jobSheetReelMovements.length) {
      lines.push("", "PAPER REEL MOVEMENTS");
      for (const movement of jobSheetReelMovements) {
        lines.push(
          `${movement.type}: Reel ${movement.reelNo} · ${movement.deltaKg} kg · ${new Date(movement.createdAt).toLocaleString("en-KE")}`,
          `Related reel: ${movement.relatedReelNo || "—"} | Notes: ${movement.notes || "—"}`,
        );
      }
    }

    if (jobSheetDispatches.length) {
      lines.push("", "DISPATCHES");
      for (const dispatch of jobSheetDispatches) {
        lines.push(
          `${dispatch.dispatchNo} | Delivery note: ${dispatch.deliveryNoteNo || "—"} | ${dispatch.status}`,
          `Vehicle: ${dispatch.vehicleRegistration || "—"} | Driver: ${dispatch.driverName || "—"} | Route: ${dispatch.route || "—"}`,
          `Dispatched: ${new Date(dispatch.dispatchedAt).toLocaleString("en-KE")} | Delivered: ${dispatch.deliveredAt ? new Date(dispatch.deliveredAt).toLocaleString("en-KE") : "—"} | Received by: ${dispatch.receivedBy || "—"}`,
          `Delivery notes: ${dispatch.deliveryNotes || "—"} | Notes: ${dispatch.notes || "—"}`,
          ...dispatch.lines.map((line) =>
            `Pallet ${line.palletNo} · ${line.location || "—"} · ${line.quantity.toLocaleString("en-KE")} units`,
          ),
        );
      }
    }

    const text = lines.join("\n");
    setJobSheetShareStatus("");
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: `Job sheet ${selectedJob.jobNo}`, text });
        setJobSheetShareStatus("Job sheet shared.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setJobSheetShareStatus("Job sheet copied to clipboard. Paste it into a message to share.");
      } else {
        throw new Error("Sharing is not supported in this browser.");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setJobSheetShareStatus(error instanceof Error ? error.message : String(error));
    }
  };

  if (!canAccessDashboardView(view)) return null;

  return (
    <div className={`production-dashboard-shell${view === "stations" && stationMachineName ? " is-station-screen" : ""}`}>
      {isMobileMenuOpen && (
        <button
          aria-label="Close production menu"
          className="production-sidebar-backdrop"
          onClick={() => setIsMobileMenuOpen(false)}
          type="button"
        />
      )}
      <aside className={`production-sidebar${isMobileMenuOpen ? " is-open" : ""}`}>
        <div className="production-brand">
          <div className="production-brand-lockup">
            <BrandLogo className="production-brand-wordmark" />
            <small>Production</small>
          </div>
          <button
            aria-label="Close production menu"
            className="production-mobile-menu-close"
            onClick={() => setIsMobileMenuOpen(false)}
            type="button"
          >
            <FiX aria-hidden="true" />
          </button>
        </div>

        <nav className="production-side-nav" id="production-side-navigation" aria-label="Production navigation">
          {WORKSPACE_GROUPS.map((group) => {
            const groupItems = visibleWorkspaceItems.filter((item) => item.group === group.id);
            if (!groupItems.length) return null;
            const isExpanded = expandedNavGroup === group.id;
            const contentId = `production-nav-${group.id}`;
            return (
              <section className="production-nav-group" key={group.id}>
                <button
                  aria-controls={contentId}
                  aria-expanded={isExpanded}
                  className="production-nav-group-toggle"
                  onClick={() => setExpandedNavGroup(isExpanded ? null : group.id)}
                  type="button"
                >
                  <span>{group.label}</span>
                  <FiChevronDown className={isExpanded ? "is-expanded" : ""} aria-hidden="true" />
                </button>
                {isExpanded && (
                  <div className="production-nav-group-items" id={contentId}>
                    {groupItems.map((item) => (
                      <button
                        aria-current={view === item.id ? "page" : undefined}
                        className={`production-nav-item${view === item.id ? " is-active" : ""}`}
                        key={item.id}
                        onClick={() => navigateTo(item.id)}
                        type="button"
                      >
                        <span className="production-nav-icon" aria-hidden="true"><item.icon /></span>
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            );
          })}

        </nav>

        <div className="production-sidebar-footer">
          {isCompanyOwner && (
            <button
              aria-current={view === "company" ? "page" : undefined}
              className={`production-footer-link${view === "company" ? " is-active" : ""}`}
              onClick={() => navigateTo("company")}
              type="button"
            >
              <span className="production-nav-icon" aria-hidden="true"><FiUsers /></span>
              Manage company
            </button>
          )}
          {canManageAccess && (
            <button
              aria-current={view === "access-control" ? "page" : undefined}
              className={`production-footer-link${view === "access-control" ? " is-active" : ""}`}
              onClick={() => navigateTo("access-control")}
              type="button"
            >
              <span className="production-nav-icon" aria-hidden="true"><FiUsers /></span>
              Access control
            </button>
          )}
          {canManageAccess && (
            <Link className="production-footer-link" href="/admin#system-metrics">
              <span className="production-nav-icon" aria-hidden="true"><FiActivity /></span>
              Metrics dashboard
            </Link>
          )}
          <Link className="production-footer-link production-design-studio-link" href="/production/studio">
            <span className="production-nav-icon" aria-hidden="true"><FiPenTool /></span>
            Design Studio
          </Link>
          <button
            aria-current={view === "account" ? "page" : undefined}
            className={`production-user-card${view === "account" ? " is-active" : ""}`}
            onClick={() => navigateTo("account")}
            type="button"
          >
            <span className="production-user-avatar" aria-hidden="true">
              {accountName.slice(0, 1).toUpperCase()}
            </span>
            <span>
              <strong>{accountName}</strong>
              <small>
                {workspaces.length
                  ? `${workspaces.length} workspace${workspaces.length === 1 ? "" : "s"}`
                  : "No workspace access"}
              </small>
            </span>
          </button>
        </div>
      </aside>

      <div className="production-dashboard-main">
        <header className="production-topbar">
          <div className="production-topbar-heading">
            <button
              aria-controls="production-side-navigation"
              aria-expanded={isMobileMenuOpen}
              aria-label="Open production menu"
              className="production-mobile-menu-button"
              onClick={() => setIsMobileMenuOpen(true)}
              type="button"
            >
              <FiMenu aria-hidden="true" />
            </button>
            <div>
              <p className="production-breadcrumb">Production <span>/</span> {pageTitle}</p>
              <h1>{pageTitle}</h1>
            </div>
          </div>
          <div className="production-topbar-actions">
            <ThemeToggleButton className="theme-toggle theme-toggle-inline" />
            <ProductionNotificationBell />
            {view === "account" && isCompanyOwner && (
              <button
                className="production-refresh-button"
                onClick={() => navigateTo("company")}
                type="button"
              >
                Manage company
              </button>
            )}
            {view === "company" && (
              <button
                className="production-refresh-button"
                onClick={() => navigateTo("account")}
                type="button"
              >
                Back to account
              </button>
            )}
            <form action={signOutOfPackStudio} className="account-signout-form">
              <button className="production-refresh-button" type="submit">
                <FiLogOut aria-hidden="true" />
                Sign out
              </button>
            </form>
            {workspaceFilterOptions.length > 1 && (
              <label className="production-workspace-filter">
                <span>Workspace</span>
                <select
                  aria-label="Filter dashboard by workspace"
                  onChange={(event) => {
                    setWorkspaceFilter(event.target.value);
                    setSelectedJob(null);
                    setEditingOriginationJob(null);
                    setProductCreationStatus("");
                    setCustomerCreationStatus("");
                  }}
                  value={workspaceFilter}
                >
                  <option value="all">All workspaces</option>
                  {workspaceFilterOptions.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                  ))}
                </select>
              </label>
            )}
            <button
              aria-label="Refresh dashboard data"
              className="production-refresh-button"
              disabled={isRefreshing}
              onClick={() => startRefresh(() => router.refresh())}
              type="button"
            >
              {isRefreshing ? (
                <FiLoader className="production-refresh-spinner" aria-hidden="true" />
              ) : (
                <FiRefreshCw aria-hidden="true" />
              )}
              Refresh
            </button>
          </div>
        </header>

        <main className="production-dashboard-content">
          {view === "account" ? (
            <div className="production-page-content">
              {companyInvitationsContent}
              {accountContent}
            </div>
          ) : view === "company" ? (
            <div className="production-page-content">
              {companyContent ?? (
                <section className="production-panel">
                  <div className="production-panel-heading">
                    <div>
                      <span className="production-panel-kicker">COMPANY WORKSPACE</span>
                      <h2>Company settings unavailable</h2>
                    </div>
                  </div>
                  <p className="production-reel-explainer">
                    This account is not linked to a company workspace. Open Account to create or connect a company.
                  </p>
                  <button
                    className="production-primary-button"
                    onClick={() => navigateTo("account")}
                    type="button"
                  >
                    Open Account
                  </button>
                </section>
              )}
            </div>
          ) : view === "access-control" ? (
            <div className="production-page-content">{accessControlContent}</div>
          ) : view === "order-detail" ? (
            <div className="production-page-content">
              <section className="production-panel production-list-panel production-order-details">
                <div className="production-panel-heading production-order-detail-heading">
                  <div className="production-order-detail-title">
                    <span className="production-panel-kicker">BOOKED ORDER</span>
                    <h2>{selectedJob?.jobNo || "Order details"}</h2>
                    {selectedJob && (
                      <p>{selectedJob.jobName} <span>·</span> {selectedJob.customer}</p>
                    )}
                  </div>
                  <div className="production-quote-actions">
                    <button
                      className="production-table-action"
                      onClick={() => {
                        setIsSchedulingCorrugator(false);
                        setView("Order Booking");
                      }}
                      type="button"
                    >
                      Back to Order Booking
                    </button>
                    {selectedJob && (isAdmin || productionWorkspaceIds.has(selectedJob.workspaceId)) && (
                      <button
                        className="production-primary-button"
                        disabled={
                          selectedCorrugatorSchedule?.status === "COMPLETED" &&
                          !canRescheduleCorrugator
                        }
                        onClick={() => setIsSchedulingCorrugator((open) => !open)}
                        type="button"
                      >
                        {selectedCorrugatorSchedule?.status === "COMPLETED"
                          ? canRescheduleCorrugator
                            ? `Reschedule balance (${selectedCorrugatorBalance.toLocaleString("en-KE")})`
                            : "Corrugating completed"
                          : selectedCorrugatorSchedule
                            ? "Update corrugator schedule"
                            : "Schedule to Corrugator"}
                      </button>
                    )}
                  </div>
                </div>
                {jobSheetLoading ? (
                  <p className="production-quote-message production-order-details-loading" role="status">
                    Loading order details…
                  </p>
                ) : (
                  <div className="production-printing-details production-order-detail-grid">
                    {[
                      ["Order no.", typeof jobSheetData?.jobNo === "string" ? jobSheetData.jobNo : selectedJob?.jobNo],
                      ["Customer", typeof jobSheetData?.customer === "string" ? jobSheetData.customer : selectedJob?.customer],
                      ["Customer PO", typeof jobSheetData?.customerPO === "string" ? jobSheetData.customerPO : ""],
                      ["Product", typeof jobSheetData?.jobName === "string" ? jobSheetData.jobName : selectedJob?.jobName],
                      ["Item code", typeof jobSheetData?.itemCode === "string" ? jobSheetData.itemCode : ""],
                      ["Carton type", typeof jobSheetData?.boxType === "string" ? jobSheetData.boxType : selectedJob?.cartonSpec],
                      ["Size", selectedJob?.size],
                      ["Order quantity", typeof jobSheetData?.orderQty === "string"
                        ? Number(jobSheetData.orderQty).toLocaleString("en-KE")
                        : selectedJob?.orderQty?.toLocaleString("en-KE")],
                      ["Order date", typeof jobSheetData?.orderDate === "string" ? jobSheetData.orderDate : ""],
                      ["Delivery date", typeof jobSheetData?.deliveryDate === "string" ? jobSheetData.deliveryDate : selectedJob?.deliveryDate],
                      ["Workflow stage", typeof jobSheetData?.workflowStage === "string" ? jobSheetData.workflowStage : selectedJob?.workflowStage],
                      ["Top liner", typeof jobSheetData?.topLiner === "string" ? jobSheetData.topLiner : ""],
                      ["Medium", typeof jobSheetData?.medium === "string" ? jobSheetData.medium : ""],
                      ["Bottom liner", typeof jobSheetData?.bottomLiner === "string" ? jobSheetData.bottomLiner : ""],
                    ].map(([label, value]) => (
                      <div
                        className={`production-printing-detail production-order-detail-card${label === "Order quantity" ? " is-order-quantity" : ""}${label === "Workflow stage" ? " is-order-stage" : ""}`}
                        key={label}
                      >
                        <span>{label}</span>
                        <strong className={label === "Workflow stage" ? "production-order-stage-value" : undefined}>
                          {value || "—"}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
                {selectedCorrugatorSchedule && (
                  <div className="production-order-schedule-status" role="status">
                    <span>Corrugator schedule</span>
                    <strong>{selectedCorrugatorSchedule.status.replaceAll("_", " ")}</strong>
                    <span>
                      {formatScheduleDate(selectedCorrugatorSchedule.scheduledStartAt)}
                      {" – "}
                      {formatScheduleDate(selectedCorrugatorSchedule.scheduledEndAt)}
                    </span>
                  </div>
                )}
                {isSchedulingCorrugator && selectedJob && (
                  <CorrugatorScheduleForm
                    existingSchedule={selectedCorrugatorSchedule}
                    job={selectedJob}
                    machines={machines}
                    maintenancePlans={maintenancePlans}
                    maintenanceTickets={maintenanceTickets}
                    onCancel={() => setIsSchedulingCorrugator(false)}
                    onSaved={() => {
                      setIsSchedulingCorrugator(false);
                      setSelectedJob((current) =>
                        current ? { ...current, workflowStage: "Board Production" } : current,
                      );
                      setJobSheetData((current) =>
                        current ? { ...current, workflowStage: "Board Production" } : current,
                      );
                      router.refresh();
                    }}
                  />
                )}
              </section>
            </div>
          ) : view === "job-sheet" ? (
            <div className="production-page-content">
              <section
                className="production-panel production-list-panel production-job-sheet"
                id="production-job-sheet"
              >
                <div className="production-panel-heading production-no-print">
                  <div>
                    <span className="production-panel-kicker">JOB SHEET</span>
                    <h2>{selectedJob?.jobName || selectedJob?.jobNo || "Production job sheet"}</h2>
                  </div>
                  <div className="production-quote-actions production-no-print">
                    <button
                      className="production-table-action"
                      onClick={() => navigateTo(hasDesignerRole ? "origination" : "jobs")}
                      type="button"
                    >
                      {hasDesignerRole ? "Back to Origination" : "Back to jobs"}
                    </button>
                    <button
                      className="production-table-action"
                      disabled={jobSheetLoading || Boolean(jobSheetError)}
                      onClick={printJobSheet}
                      type="button"
                    >
                      Print job sheet
                    </button>
                    <button
                      className="production-primary-button"
                      disabled={jobSheetLoading || Boolean(jobSheetError) || !selectedJob}
                      onClick={() => void shareJobSheet()}
                      type="button"
                    >
                      Share job sheet
                    </button>
                  </div>
                </div>
                {jobSheetShareStatus && (
                  <p className="production-quote-message production-no-print" role="status">
                    {jobSheetShareStatus}
                  </p>
                )}
                {jobSheetLoading ? (
                  <p className="production-quote-message" role="status">Loading job sheet…</p>
                ) : jobSheetError ? (
                  <p className="production-order-booking-error" role="alert">{jobSheetError}</p>
                ) : (
                  <div className="production-job-sheet-template">
                    <div className="production-job-sheet-page">
                      <header className="production-job-sheet-template-header">
                        <BrandLogo className="production-job-sheet-logo" />
                        <dl>
                          <div><dt>No.</dt><dd>{selectedJob?.jobNo || "—"}</dd></div>
                          <div>
                            <dt>Issued</dt>
                            <dd>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date())}</dd>
                          </div>
                        </dl>
                      </header>
                    <section className="production-job-sheet-section">
                      <h3>JOB</h3>
                      <ProductionJobSheetFieldGrid fields={jobSheetJobDetails} />
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>BOX SPECIFICATION</h3>
                      <ProductionJobSheetFieldGrid fields={jobSheetBoxDetails} />
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>ARTWORK</h3>
                      <ProductionJobSheetArtworkPreviews
                        artworkVersionFormat={artworkVersionFormat}
                        attachments={jobSheetAttachments}
                      />
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>BOARD SPECIFICATION</h3>
                      <ProductionJobSheetFieldGrid fields={jobSheetBoardSpecificationDetails} />
                      {jobSheetBoardAdditionalDetails.length > 0 && (
                        <ProductionJobSheetFieldGrid fields={jobSheetBoardAdditionalDetails} />
                      )}
                      <div className="production-job-sheet-subsection">
                        <h4>BOARD &amp; CUTTING</h4>
                        <ProductionJobSheetFieldGrid fields={jobSheetBoardCuttingDetails} />
                      </div>
                      <div className="production-job-sheet-subsection">
                        <h4>QUANTITY &amp; MATERIAL REQUIREMENT</h4>
                        <ProductionJobSheetFieldGrid fields={jobSheetQuantityDetails} />
                      </div>
                      <div className="production-job-sheet-subsection">
                        <h4>Corrugating schedule</h4>
                        <ProductionJobSheetOperationSummary
                          emptyMessage="No corrugating operation has been scheduled."
                          schedules={jobSheetBoardSchedules}
                        />
                      </div>
                      <div className="production-job-sheet-subsection">
                        <h4>Board and material movements</h4>
                        {jobSheetStockMovements.length || jobSheetReelMovements.length ? (
                          <div className="production-table-scroll">
                            <table className="production-jobs-table">
                              <thead>
                                <tr>
                                  <th>Recorded</th>
                                  <th>Movement</th>
                                  <th>Material / reel</th>
                                  <th>Quantity</th>
                                  <th>Reference</th>
                                  <th>Notes</th>
                                </tr>
                              </thead>
                              <tbody>
                                {jobSheetStockMovements.map((movement) => (
                                  <tr key={`stock-${movement.id}`}>
                                    <td>{new Date(movement.createdAt).toLocaleString("en-KE")}</td>
                                    <td>{movement.type}</td>
                                    <td>{movement.material.code} · {movement.material.name}</td>
                                    <td>{movement.quantity} {movement.material.unit}</td>
                                    <td>{movement.reference || "—"}</td>
                                    <td>{movement.notes || "—"}</td>
                                  </tr>
                                ))}
                                {jobSheetReelMovements.map((movement) => (
                                  <tr key={`reel-${movement.id}`}>
                                    <td>{new Date(movement.createdAt).toLocaleString("en-KE")}</td>
                                    <td>{movement.type}</td>
                                    <td>Reel {movement.reelNo}{movement.relatedReelNo ? ` · related ${movement.relatedReelNo}` : ""}</td>
                                    <td>{movement.deltaKg} kg</td>
                                    <td>{movement.jobNo || "—"}</td>
                                    <td>{movement.notes || "—"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="production-chart-empty">No board or material movements recorded.</p>
                        )}
                      </div>
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>SPECIAL INSTRUCTIONS</h3>
                      <p className="production-job-sheet-instructions">
                        {jobSheetValue("specialInstructions") || jobSheetValue("instructions") || "—"}
                      </p>
                      {jobSheetAdditionalDetails.length > 0 && (
                        <ProductionJobSheetFieldGrid fields={jobSheetAdditionalDetails} />
                      )}
                    </section>

                    <div className="production-job-sheet-signatures">
                      {["Prepared by", "Approved by", "Received by (production)"].map((label) => (
                        <div key={label}><span>{label}</span><i /></div>
                      ))}
                    </div>
                    <footer className="production-job-sheet-page-footer">Powered by PackStudio.app · Page 1 of 2</footer>
                    </div>

                    <div className="production-job-sheet-page">
                      <header className="production-job-sheet-template-header production-job-sheet-template-header-compact">
                        <BrandLogo className="production-job-sheet-logo" />
                        <span>{selectedJob?.jobNo || "—"} · {selectedJob?.jobName || "—"} · {selectedJob?.size || "—"}</span>
                      </header>

                    <section className="production-job-sheet-section">
                      <h3>PRINTING</h3>
                      {jobSheetSectionDetails.printing.length > 0 && (
                        <ProductionJobSheetFieldGrid fields={jobSheetSectionDetails.printing} />
                      )}
                      <ProductionJobSheetOperationSummary
                        emptyMessage="No printing operation has been scheduled."
                        schedules={jobSheetPrintingSchedules}
                      />
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>CONVERTING (SLOT, JOINT)</h3>
                      {jobSheetSectionDetails.converting.length > 0 && (
                        <ProductionJobSheetFieldGrid fields={jobSheetSectionDetails.converting} />
                      )}
                      <ProductionJobSheetOperationSummary
                        emptyMessage="No converting operations have been scheduled."
                        schedules={jobSheetConvertingSchedules}
                      />
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>QUALITY CONTROL</h3>
                      {jobSheetSectionDetails.quality.length > 0 && (
                        <ProductionJobSheetFieldGrid fields={jobSheetSectionDetails.quality} />
                      )}
                      <ProductionJobSheetOperationSummary
                        emptyMessage="No quality-control operation has been scheduled."
                        schedules={jobSheetQualitySchedules}
                      />
                      {jobSheetInspections.length ? (
                        <div className="production-table-scroll">
                          <table className="production-jobs-table">
                            <thead>
                              <tr>
                                <th>Inspection</th>
                                <th>Type / operation</th>
                                <th>Result</th>
                                <th>Sample</th>
                                <th>Rejected</th>
                                <th>Inspector / date</th>
                                <th>Checks</th>
                                <th>Notes</th>
                              </tr>
                            </thead>
                            <tbody>
                              {jobSheetInspections.map((inspection) => (
                                <tr key={inspection.inspectionNo}>
                                  <td>{inspection.inspectionNo}</td>
                                  <td>{inspection.inspectionType} / {inspection.operation || "General"}</td>
                                  <td>{inspection.result}</td>
                                  <td>{inspection.sampleQty.toLocaleString("en-KE")}</td>
                                  <td>{inspection.rejectedQty.toLocaleString("en-KE")}</td>
                                  <td>{inspection.inspectorName} · {new Date(inspection.inspectedAt).toLocaleString("en-KE")}</td>
                                  <td>{formatJobSheetValue(inspection.checks) || "—"}</td>
                                  <td>{inspection.notes || "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="production-chart-empty">No quality inspections recorded.</p>
                      )}

                      <div className="production-job-sheet-subsection">
                        <h4>Nonconformances</h4>
                      {jobSheetNonconformances.length ? (
                        <div className="production-table-scroll">
                          <table className="production-jobs-table">
                            <thead>
                              <tr>
                                <th>NCR</th>
                                <th>Status / severity</th>
                                <th>Description</th>
                                <th>Affected qty</th>
                                <th>Disposition</th>
                                <th>Root cause</th>
                                <th>Corrective action</th>
                                <th>Resolution</th>
                              </tr>
                            </thead>
                            <tbody>
                              {jobSheetNonconformances.map((nonconformance) => (
                                <tr key={nonconformance.ncrNo}>
                                  <td>{nonconformance.ncrNo}</td>
                                  <td>{nonconformance.status} / {nonconformance.severity}</td>
                                  <td>{nonconformance.description}</td>
                                  <td>{nonconformance.affectedQty.toLocaleString("en-KE")}</td>
                                  <td>{nonconformance.disposition}</td>
                                  <td>{nonconformance.rootCause || "—"}</td>
                                  <td>{nonconformance.correctiveAction || "—"}</td>
                                  <td>{nonconformance.resolutionNotes || "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="production-chart-empty">No nonconformances recorded.</p>
                      )}
                      </div>
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>PACKING</h3>
                      {jobSheetSectionDetails.packing.length > 0 && (
                        <ProductionJobSheetFieldGrid fields={jobSheetSectionDetails.packing} />
                      )}
                      <ProductionJobSheetOperationSummary
                        emptyMessage="No packing operation has been scheduled."
                        schedules={jobSheetPackingSchedules}
                      />
                      {jobSheetPallets.length ? (
                        <div className="production-table-scroll">
                          <table className="production-jobs-table">
                            <thead>
                              <tr>
                                <th>Pallet</th>
                                <th>Received</th>
                                <th>Available</th>
                                <th>Location</th>
                                <th>Received at</th>
                                <th>Notes</th>
                              </tr>
                            </thead>
                            <tbody>
                              {jobSheetPallets.map((pallet) => (
                                <tr key={pallet.id}>
                                  <td>{pallet.palletNo}</td>
                                  <td>{pallet.quantityReceived.toLocaleString("en-KE")}</td>
                                  <td>{pallet.quantityAvailable.toLocaleString("en-KE")}</td>
                                  <td>{pallet.location || "—"}</td>
                                  <td>{new Date(pallet.receivedAt).toLocaleString("en-KE")}</td>
                                  <td>{pallet.notes || "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="production-chart-empty">No warehouse pallets received.</p>
                      )}
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>DISPATCH</h3>
                      {jobSheetSectionDetails.dispatch.length > 0 && (
                        <ProductionJobSheetFieldGrid fields={jobSheetSectionDetails.dispatch} />
                      )}
                      {jobSheetDispatches.length ? (
                        jobSheetDispatches.map((dispatch) => (
                          <article className="production-quote-card production-job-sheet-dispatch" key={dispatch.id}>
                            <div className="production-quote-card-header">
                              <div>
                                <span className={`production-schedule-status status-${dispatch.status.toLowerCase()}`}>{dispatch.status}</span>
                                <h4>{dispatch.dispatchNo}</h4>
                                <p>Delivery note {dispatch.deliveryNoteNo || "—"}</p>
                              </div>
                              <div className="production-quote-total">
                                <span>Dispatched</span>
                                <strong>{new Date(dispatch.dispatchedAt).toLocaleString("en-KE")}</strong>
                              </div>
                            </div>
                            <div className="production-printing-details">
                              {[
                                ["Vehicle", dispatch.vehicleRegistration],
                                ["Driver", dispatch.driverName],
                                ["Route", dispatch.route],
                                ["Status", dispatch.status],
                                ["Delivered", dispatch.deliveredAt ? new Date(dispatch.deliveredAt).toLocaleString("en-KE") : ""],
                                ["Received by", dispatch.receivedBy],
                                ["Delivery notes", dispatch.deliveryNotes],
                                ["Dispatch notes", dispatch.notes],
                              ].filter(([, value]) => Boolean(value)).map(([label, value]) => (
                                <div className="production-printing-detail" key={label}>
                                  <span>{label}</span>
                                  <strong>{value || "—"}</strong>
                                </div>
                              ))}
                            </div>
                            {dispatch.lines.length ? (
                              <div className="production-table-scroll">
                                <table className="production-jobs-table">
                                  <thead>
                                    <tr>
                                      <th>Pallet</th>
                                      <th>Location</th>
                                      <th>Quantity</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {dispatch.lines.map((line) => (
                                      <tr key={`${dispatch.id}-${line.palletId}`}>
                                        <td>{line.palletNo}</td>
                                        <td>{line.location || "—"}</td>
                                        <td>{line.quantity.toLocaleString("en-KE")}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="production-chart-empty">No pallet lines recorded for this dispatch.</p>
                            )}
                          </article>
                        ))
                      ) : (
                        <p className="production-chart-empty">No dispatches recorded.</p>
                      )}
                    </section>

                    <section className="production-job-sheet-section">
                      <h3>PRODUCTION TRACKING</h3>
                      {jobSheetRuns.length ? (
                        <div className="production-table-scroll">
                          <table className="production-jobs-table">
                            <thead>
                              <tr>
                                <th>Stage</th>
                                <th>Date</th>
                                <th>Machine</th>
                                <th>Operator</th>
                                <th>Good qty</th>
                                <th>Rejects</th>
                                <th>Notes</th>
                              </tr>
                            </thead>
                            <tbody>
                              {jobSheetRuns.map((run, index) => (
                                <tr key={`${run.scheduleId}-${run.recordedAt}-${index}`}>
                                  <td>{run.operation}</td>
                                  <td>{new Date(run.recordedAt).toLocaleString("en-KE")}</td>
                                  <td>{run.machineLabel || "—"}</td>
                                  <td>{run.recordedByName || "—"}</td>
                                  <td>{run.goodQty.toLocaleString("en-KE")}</td>
                                  <td>{run.rejectedQty.toLocaleString("en-KE")}</td>
                                  <td>{run.notes || "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="production-chart-empty">No operator production records have been entered.</p>
                      )}
                    </section>
                    <div className="production-job-sheet-signatures">
                      {["Production supervisor", "QC approved", "Dispatch / driver"].map((label) => (
                        <div key={label}><span>{label}</span><i /></div>
                      ))}
                    </div>
                    <footer className="production-job-sheet-page-footer">Powered by PackStudio.app · Page 2 of 2</footer>
                    </div>
                  </div>
                )}
              </section>
            </div>
          ) : view === "printing-detail" ? (
            <div className="production-page-content">
              <section className="production-panel production-list-panel">
                <div className="production-panel-heading">
                  <div>
                    <span className="production-panel-kicker">PRINTING JOB</span>
                    <h2>{selectedJob?.jobName || selectedJob?.jobNo || "Selected job"}</h2>
                  </div>
                  <button
                    className="production-table-action"
                    onClick={() => {
                      setPrintingData(null);
                      setPrintingAttachments([]);
                      setView("Printing");
                    }}
                    type="button"
                  >
                    Back to Printing
                  </button>
                </div>
                {printingLoading ? (
                  <p className="production-quote-message" role="status">Loading printing details…</p>
                ) : (
                  <div className="production-printing-job-layout">
                    <div className="production-printing-details-panel">
                      <h3>Job details</h3>
                      <div className="production-printing-details">
                        {[
                          ["Job no.", selectedJob?.jobNo],
                          ["Customer", selectedJob?.customer],
                          ["Carton spec", selectedJob?.cartonSpec],
                          ["Closure type", typeof printingData?.closureType === "string" ? printingData.closureType : ""],
                          ["Size", selectedJob?.size],
                          ["Order qty", selectedJob?.orderQty?.toLocaleString("en-KE")],
                          ["Printing", normalizeJobPrintStatus(printingData?.printing)],
                          ["Planned machine", printingMachineStatus],
                          ["Method", typeof printingData?.printMethod === "string" ? printingData.printMethod : ""],
                          ["Colour", typeof printingData?.printColor === "string" ? printingData.printColor : ""],
                          ["Ink type", typeof printingData?.inkType === "string" ? printingData.inkType : ""],
                          ["Artwork ref", typeof printingData?.artworkRef === "string" ? printingData.artworkRef : ""],
                          ["Plate / cylinder", typeof printingData?.plateRef === "string" ? printingData.plateRef : ""],
                          ["Print area", typeof printingData?.printArea === "string" ? printingData.printArea : ""],
                          ["Registration", typeof printingData?.registration === "string" ? printingData.registration : ""],
                          ["Print position", typeof printingData?.printPosition === "string" ? printingData.printPosition : ""],
                          ["Instructions", typeof printingData?.printInstructions === "string" ? printingData.printInstructions : ""],
                        ].map(([label, value]) => (
                          <div className="production-printing-detail" key={label}>
                            <span>{label}</span>
                            <strong>{value || "—"}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                    {!printingLoading && (
                      <div className="production-printing-artwork">
                        <h3>Artwork</h3>
                        {printingAttachments.length ? (
                          <div className="production-printing-artwork-files">
                            {printingAttachments.map((attachment, index) => (
                              <PrintingArtworkViewer
                                attachment={attachment}
                                fitViewport={index === 0}
                                key={attachment.id}
                              />
                            ))}
                          </div>
                        ) : (
                          <p>No artwork attached to this job.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="production-page-content">
              {view === "overview" &&
                canAccessDashboardView("overview") &&
                canAccessDashboardView("stations") &&
                (
                <label className="production-dashboard-picker">
                  <span className="production-dashboard-picker-label">Dashboard</span>
                  <span className="production-dashboard-picker-control">
                    <select
                      value={overviewDashboard}
                      onChange={(event) =>
                        setOverviewDashboard(
                          event.currentTarget.value === "production" ? "production" : "sales",
                        )
                      }
                    >
                      <option value="sales">Sales</option>
                      <option value="production">Machine Performance</option>
                    </select>
                  </span>
                </label>
                )}
              <div className="production-page-intro">
                <p>{pageDescription}</p>
                {view === "overview" && overviewDashboard === "sales" && canBookOrders ? (
                  <div className="production-dashboard-creation-actions">
                    <button
                      className="production-primary-button"
                      onClick={() => {
                        setProductCreationStatus("");
                        setIsCreatingProduct(true);
                      }}
                      type="button"
                    >
                      <FiPlus aria-hidden="true" /> Create product
                    </button>
                    <button
                      className="production-primary-button"
                      onClick={() => {
                        setCustomerCreationStatus("");
                        setIsCreatingCustomer(true);
                      }}
                      type="button"
                    >
                      <FiPlus aria-hidden="true" /> Create customer
                    </button>
                  </div>
                ) : view === "Order Booking" && canBookOrders ? (
                  <button
                    className="production-primary-button"
                    onClick={() => setIsBookingOrder(true)}
                    type="button"
                  >
                    <FiPlus aria-hidden="true" /> Book order
                  </button>
                ) : null}
              </div>
              {view === "overview" && overviewDashboard === "sales" && productCreationStatus && (
                <p className="production-order-booking-status" role="status">
                  {productCreationStatus}
                </p>
              )}
              {view === "overview" && overviewDashboard === "sales" && customerCreationStatus && (
                <p className="production-order-booking-status" role="status">
                  {customerCreationStatus}
                </p>
              )}

              {view === "overview" ? overviewDashboard === "production" ? (
                planningWorkspaceIds.size ? (
                  <MachinePerformanceDashboard
                    machines={stationMachines}
                    schedules={stationSchedules}
                    analysisDays={stationAnalysisDays}
                    stoppages={stationStoppageRecords}
                    runTotals={stationRunTotals}
                  />
                ) : (
                  <section className="production-panel production-list-panel">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">CAPACITY & SEQUENCING</span>
                        <h2>Planning access required</h2>
                      </div>
                    </div>
                    <p className="production-chart-empty">
                      Ask your workspace administrator for planning view or edit access.
                    </p>
                  </section>
                )
              ) : (
                <>
                  <section className="production-kpi-grid" aria-label="Sales key performance indicators">
                    <article className="production-kpi-card">
                      <span className="production-kpi-icon kpi-blue" aria-hidden="true"><FiBriefcase /></span>
                      <p>Jobs in register</p>
                      <strong>{visibleJobs.length}</strong>
                      <small>Across selected workspaces</small>
                    </article>
                    <article className="production-kpi-card">
                      <span className="production-kpi-icon kpi-amber" aria-hidden="true"><FiCalendar /></span>
                      <p>Due this week</p>
                      <strong>{dueThisWeek.length}</strong>
                      <small>Next 7 calendar days</small>
                    </article>
                    <article className="production-kpi-card">
                      <span className="production-kpi-icon kpi-red" aria-hidden="true"><FiAlertTriangle /></span>
                      <p>Past delivery date</p>
                      <strong>{overdueJobs.length}</strong>
                      <small>Shared jobs past due</small>
                    </article>
                    <article className="production-kpi-card">
                      <span className="production-kpi-icon kpi-green" aria-hidden="true"><FiPackage /></span>
                      <p>Units on job register</p>
                      <strong>{orderUnits.toLocaleString("en-KE")}</strong>
                      <small>Total order quantities</small>
                    </article>
                  </section>

                  <section className="production-chart-grid" aria-label="Sales and order visualizations">
                    <article className="production-panel">
                      <div className="production-panel-heading">
                        <div>
                          <span className="production-panel-kicker">WORK IN PROGRESS</span>
                          <h2>Jobs by workflow stage</h2>
                        </div>
                        <span className="production-panel-total">{visibleJobs.length} total</span>
                      </div>
                      <div className="production-stage-chart">
                        {stageCounts.map(({ stage, count }) => (
                          <button
                            className="production-stage-bar-row"
                            key={stage}
                            onClick={() => navigateTo(stage)}
                            type="button"
                          >
                            <span>{stage}</span>
                            <span className="production-bar-track">
                              <span
                                className={`production-bar-fill stage-fill-${stage.toLowerCase().replaceAll(" ", "-")}`}
                                style={{ width: `${count ? Math.max(6, count / barMax * 100) : 0}%` }}
                              />
                            </span>
                            <strong>{count}</strong>
                          </button>
                        ))}
                      </div>
                      {!visibleJobs.length && (
                        <p className="production-chart-empty">Shared jobs will appear here as workspaces create them.</p>
                      )}
                    </article>

                    <article className="production-panel">
                      <div className="production-panel-heading">
                        <div>
                          <span className="production-panel-kicker">DELIVERY SCHEDULE</span>
                          <h2>Due in the next 7 days</h2>
                        </div>
                        <span className="production-panel-total">{dueThisWeek.length} jobs</span>
                      </div>
                      <div
                        className="production-delivery-chart"
                        role="img"
                        aria-label={`Jobs due by day for the next seven days: ${deliveryDays.map((day) => `${day.label} ${day.count}`).join(", ")}`}
                      >
                        {deliveryDays.map((day) => (
                          <div className="production-delivery-day" key={day.key}>
                            <span className="production-delivery-value">{day.count || ""}</span>
                            <div className="production-delivery-track">
                              <span style={{ height: `${day.count ? Math.max(10, day.count / deliveryMax * 100) : 0}%` }} />
                            </div>
                            <span className="production-delivery-label">{day.label}</span>
                          </div>
                        ))}
                      </div>
                    </article>

                    <article className="production-panel">
                      <div className="production-panel-heading">
                        <div>
                          <span className="production-panel-kicker">ORDER VOLUME</span>
                          <h2>Units by workflow stage</h2>
                        </div>
                        <span className="production-panel-total">{orderUnits.toLocaleString("en-KE")} units</span>
                      </div>
                      <div
                        aria-label={`Order units by workflow stage: ${stageOrderUnits.map(({ stage, units }) => `${stage} ${units}`).join(", ")}`}
                        className="production-volume-chart"
                        role="img"
                      >
                        {stageOrderUnits.map(({ stage, units }) => (
                          <div className="production-volume-row" key={stage}>
                            <span>{stage}</span>
                            <span className="production-bar-track">
                              <span
                                className={`production-bar-fill stage-fill-${stage.toLowerCase().replaceAll(" ", "-")}`}
                                style={{ width: `${units ? Math.max(3, units / maxStageOrderUnits * 100) : 0}%` }}
                              />
                            </span>
                            <strong>{units.toLocaleString("en-KE")}</strong>
                          </div>
                        ))}
                      </div>
                      {!orderUnits && (
                        <p className="production-chart-empty">Order quantities will appear here as jobs are added.</p>
                      )}
                    </article>
                  </section>

                  <section className="production-panel production-recent-panel">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">LATEST UPDATES</span>
                        <h2>Recent production jobs</h2>
                      </div>
                      <button className="production-text-action" onClick={() => navigateTo("jobs")} type="button">
                        View all jobs
                      </button>
                    </div>
                    <JobTable
                      jobs={visibleJobs.slice(0, 5)}
                      onOpen={openJob}
                      canOpenJobSheet={canManageJobs}
                      canOpenJobSheetForJob={(job) => productionWorkspaceIds.has(job.workspaceId)}
                      canResolveJobFlag={(job) => productionWorkspaceIds.has(job.workspaceId)}
                      onFlagChanged={() => router.refresh()}
                    />
                  </section>
                </>
              ) : view === "origination" ? (
                <>
                <PlateCostCalculator
                  currency={companyCurrency}
                  customers={customers}
                  ratePerSquareInch={plateCostPerSquareInch}
                  companyLogoUrl={
                    workspaces.find((workspace) => workspace.id === companyWorkspaceId)?.logoUrl ??
                    workspaces[0]?.logoUrl ??
                    null
                  }
                />
                <section className="production-panel production-list-panel">
                  <div className="production-panel-heading">
                    <div>
                      <span className="production-panel-kicker">ARTWORK QUEUE</span>
                      <h2>All jobs</h2>
                    </div>
                    <span className="production-panel-total">{filteredOriginationJobs.length} jobs</span>
                  </div>
                  {editingOriginationJob ? (
                    <OriginationPrintDetailsForm
                      job={editingOriginationJob}
                      onCancel={() => setEditingOriginationJob(null)}
                      onSaved={() => {
                        setEditingOriginationJob(null);
                        router.refresh();
                        notifyToast("Printing details updated.");
                      }}
                    />
                  ) : (
                    <>
                      {hasDesignerRole && (
                        <ProductionJobFilters
                          search={jobsSearch}
                          onSearchChange={setJobsSearch}
                          workflowStage={jobsWorkflowStageFilter}
                          onWorkflowStageChange={setJobsWorkflowStageFilter}
                        />
                      )}
                      <JobTable
                        emptyDescription={hasActiveJobsFilter
                          ? "Try changing your search or filters."
                          : hasDesignerRole
                            ? "Jobs from all workflow stages and workspaces will appear here."
                            : "Jobs from booking through board production across workspaces will appear here."}
                        emptyHeading={hasActiveJobsFilter
                          ? "No matching jobs"
                          : "No planned jobs"}
                        jobs={filteredOriginationJobs}
                        actionLabel="View job sheet"
                        onOpen={openJob}
                        onArtworkUploaded={() => router.refresh()}
                        onFlagChanged={() => router.refresh()}
                        onEditPrintDetails={setEditingOriginationJob}
                        canFlagJobs
                        canResolveJobFlag={(job) => productionWorkspaceIds.has(job.workspaceId)}
                        onRegisterArtworkUploadTrigger={registerArtworkUploadTrigger}
                        showArtwork
                        artworkVersionFormat={artworkVersionFormat}
                        showDelivery={false}
                        showWorkspace={!hasDesignerRole}
                        jobNameOpensArtworkHistory
                        onArtworkHistory={setArtworkHistoryJob}
                      />
                    </>
                  )}
                </section>
                </>
              ) : view === "customers" ? (
                <section className="production-panel production-list-panel">
                  <div className="production-panel-heading">
                    <div>
                      <span className="production-panel-kicker">CUSTOMER CATALOG</span>
                      <h2>Customers</h2>
                    </div>
                    {canBookOrders && (
                      <button
                        className="production-primary-button"
                        onClick={() => {
                          setCustomerCreationStatus("");
                          setEditingCustomer(null);
                          setIsCreatingCustomer(true);
                        }}
                        type="button"
                      >
                        <FiPlus aria-hidden="true" /> Add customer
                      </button>
                    )}
                  </div>
                  {customerCreationStatus && (
                    <p className="production-order-booking-status" role="status">
                      {customerCreationStatus}
                    </p>
                  )}
                  <label className="production-catalog-search">
                    <span>Search customers</span>
                    <input
                      onChange={(event) => setCustomerSearch(event.target.value)}
                      placeholder="Name, contact, phone, email or address"
                      type="search"
                      value={customerSearch}
                    />
                  </label>
                  {(() => {
                    const query = customerSearch.trim().toLowerCase();
                    const availableCustomers = isAdmin
                      ? customers
                      : customers.filter((customer) => customer.active);
                    const filteredCustomers = query
                      ? availableCustomers.filter((customer) =>
                        [
                          customer.name,
                          customer.kraPin,
                          customer.contactPerson,
                          customer.phone,
                          customer.email,
                          customer.address,
                        ].some((value) => value?.toLowerCase().includes(query)),
                      )
                      : availableCustomers;
                    return filteredCustomers.length ? (
                    <div className="production-table-scroll">
                      <table className="production-jobs-table">
                        <thead>
                          <tr>
                            <th>Customer</th>
                            <th>KRA PIN</th>
                            <th>Contact person</th>
                            <th>Phone</th>
                            <th>Email</th>
                            <th>Address</th>
                            {isAdmin && <th>Status</th>}
                            {(canBookOrders || isAdmin) && <th>Actions</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {filteredCustomers.map((customer) => (
                            <tr key={customer.id}>
                              <td><strong>{customer.name}</strong></td>
                              <td>{customer.kraPin || "—"}</td>
                              <td>{customer.contactPerson || "—"}</td>
                              <td>{customer.phone || "—"}</td>
                              <td>{customer.email || "—"}</td>
                              <td>{customer.address || "—"}</td>
                              {isAdmin && (
                                <td>
                                  <span className={`production-catalog-status${customer.active ? " is-active" : " is-inactive"}`}>
                                    {customer.active ? "Active" : "Inactive"}
                                  </span>
                                </td>
                              )}
                              {(canBookOrders || isAdmin) && (
                                <td>
                                  <div className="production-catalog-row-actions">
                                    {canBookOrders && (
                                      <button
                                        className="production-text-action"
                                        onClick={() => {
                                          setCustomerCreationStatus("");
                                          setIsCreatingCustomer(false);
                                          setEditingCustomer(customer);
                                        }}
                                        type="button"
                                      >
                                        Edit
                                      </button>
                                    )}
                                    {isAdmin && (
                                      <button
                                        className="production-text-action"
                                        disabled={customerStatusActionId === customer.id}
                                        onClick={() => void toggleCustomerActive(customer)}
                                        type="button"
                                      >
                                        {customerStatusActionId === customer.id
                                          ? "Saving…"
                                          : customer.active
                                            ? "Deactivate"
                                            : "Reactivate"}
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    ) : (
                    <div className="production-empty-state">
                      <span className="production-empty-mark" aria-hidden="true"><FiUsers /></span>
                      <h3>{customerSearch.trim()
                        ? "No matching customers"
                        : isAdmin
                          ? "No customers yet"
                          : "No active customers"}</h3>
                      <p>
                        {customerSearch.trim()
                          ? "Try a different name, contact, phone, email or address."
                          : isAdmin
                            ? "Add a customer before creating products or booking orders."
                            : "Ask an administrator to activate a customer before booking orders."}
                      </p>
                    </div>
                    );
                  })()}
                </section>
              ) : view === "products" ? (
                <section className="production-panel production-list-panel">
                  <div className="production-panel-heading">
                    <div>
                      <span className="production-panel-kicker">PRODUCT CATALOG</span>
                      <h2>Products</h2>
                    </div>
                    {canBookOrders && (
                      <button
                        className="production-primary-button"
                        onClick={() => setIsCreatingProduct(true)}
                        type="button"
                      >
                        <FiPlus aria-hidden="true" /> Add product
                      </button>
                    )}
                  </div>
                  <ProductionProductCatalog
                    cartonTypes={cartonTypes}
                    canEdit={canBookOrders}
                    canManageStatus={isAdmin}
                    customers={customers}
                    artworkVersionFormat={artworkVersionFormat}
                    workspaceId={
                      workspaceFilter === "all"
                        ? defaultOrderBookingWorkspaceId
                        : workspaceFilter
                    }
                    routerRefresh={() => router.refresh()}
                  />
                </section>
              ) : view === "autopilot" ? (
                <>
                  <section className="production-autopilot-overview" aria-label="Autopilot workflow overview">
                    <div className="production-autopilot-overview-copy">
                      <span className="production-autopilot-overview-icon" aria-hidden="true"><FiZap /></span>
                      <div>
                        <span className="production-panel-kicker">ORDER TO DELIVERY</span>
                        <h2>Production, planned end to end</h2>
                        <p>Review a complete production route and paper booking checklist for every incoming order before committing the plan.</p>
                      </div>
                      <span className={`production-autopilot-state${autopilotEnabled ? " is-on" : ""}`}>
                        <i aria-hidden="true" />
                        {autopilotLoading ? "Loading status" : autopilotEnabled ? "Planning active" : "Planning paused"}
                      </span>
                    </div>
                    <ol className="production-autopilot-flow" aria-label="Production stages">
                      {["Order intake", "Origination", "Paper booking", "Board production", "Printing", "Finishing", "Quality control", "Packing"].map((stage, index) => (
                        <li key={stage}>
                          <span>{String(index + 1).padStart(2, "0")}</span>
                          <strong>{stage}</strong>
                        </li>
                      ))}
                    </ol>
                  </section>
                  <section className="production-panel production-autopilot-control">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">AUTOMATION CONTROL</span>
                        <h2>Incoming order planning</h2>
                      </div>
                      <label className="production-autopilot-workspace">
                        Workspace
                        <select
                          aria-label="Autopilot workspace"
                          onChange={(event) => setAutopilotWorkspaceChoice(event.currentTarget.value)}
                          value={autopilotWorkspaceId}
                        >
                          {workspaces.filter((workspace) => canViewProductionPlanning(workspace.role)).map((workspace) => (
                            <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="production-autopilot-toggle-row">
                      <div>
                        <strong>{autopilotEnabled ? "Autopilot is on" : "Autopilot is off"}</strong>
                        <p>When on, new bookings and approved quote conversions receive a staged route and paper booking checklist. Turning it off stops planning new orders.</p>
                      </div>
                      <button
                        aria-checked={autopilotEnabled}
                        aria-label="Production Autopilot"
                        className={`production-autopilot-switch${autopilotEnabled ? " is-on" : ""}`}
                        disabled={!canEditAutopilot || autopilotLoading || autopilotSaving || !autopilotSupported}
                        onClick={() => void setProductionAutopilot(!autopilotEnabled)}
                        role="switch"
                        type="button"
                      >
                        <span />
                      </button>
                    </div>
                    {!autopilotSupported && !autopilotLoading && (
                      <p className="production-autopilot-note">Autopilot settings are available for company workspaces.</p>
                    )}
                    {!canEditAutopilot && autopilotSupported && (
                      <p className="production-autopilot-note">A production planner or production editor can change this setting.</p>
                    )}
                    {autopilotStatus && <p className="production-order-booking-status" role="status">{autopilotStatus}</p>}
                  </section>
                  <section className="production-kpi-grid" aria-label="Autopilot production signals">
                    <article className="production-kpi-card">
                      <span className="production-kpi-icon kpi-blue" aria-hidden="true"><FiZap /></span>
                      <p>Jobs needing attention</p>
                      <strong>{autopilotSignals.length}</strong>
                      <small>Top {autopilotJobs.length} ranked jobs shown below</small>
                    </article>
                    <article className="production-kpi-card">
                      <span className="production-kpi-icon kpi-red" aria-hidden="true"><FiAlertTriangle /></span>
                      <p>Flagged blockers</p>
                      <strong>{autopilotBlockedCount}</strong>
                      <small>Resolve before committing the plan</small>
                    </article>
                    <article className="production-kpi-card">
                      <span className="production-kpi-icon kpi-amber" aria-hidden="true"><FiCalendar /></span>
                      <p>Due within 3 days</p>
                      <strong>{autopilotUrgentCount}</strong>
                      <small>Includes overdue jobs</small>
                    </article>
                  </section>
                  <section className="production-panel production-list-panel">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">LIVE RULE BASED SCAN</span>
                        <h2>Recommended next actions</h2>
                      </div>
                      <button className="production-primary-button" onClick={() => navigateTo("planning")} type="button">
                        Review production plan
                      </button>
                    </div>
                    <p className="production-autopilot-note">
                      Autopilot ranks jobs using delivery dates, active flags, and missing schedules. When enabled, it also stores a proposed end-to-end route and paper booking checklist for each incoming order; machine times, reel issues, quality results, and production output still need staff confirmation.
                    </p>
                    {autopilotJobs.length ? (
                      <div className="production-autopilot-list">
                        {autopilotJobs.map(({ job, suggestedOperation, reason, daysUntilDelivery }) => (
                          <article className="production-autopilot-item" key={job.id}>
                            <div className="production-autopilot-job">
                              <strong>{job.jobNo || "Unnumbered"} · {job.jobName || job.customer || "Untitled job"}</strong>
                              <span>{job.workspaceName} · {job.workflowStage} · {formatDate(job.deliveryDate)}</span>
                            </div>
                            <div className={`production-autopilot-reason${job.flag || (daysUntilDelivery !== null && daysUntilDelivery <= 3) ? " is-urgent" : ""}`}>
                              <strong>{reason}</strong>
                              <span>{job.flag ? "Review blocker details" : `Next operation: ${suggestedOperation}`}</span>
                            </div>
                            <button className="production-text-action" onClick={() => openJob(job)} type="button">
                              Open job
                            </button>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="production-empty-state">
                        <span className="production-empty-mark" aria-hidden="true"><FiCheckCircle /></span>
                        <h3>No production risks found</h3>
                        <p>Jobs with a close delivery date, a blocker, a missing target date, or an unscheduled next operation will appear here.</p>
                      </div>
                    )}
                  </section>
                  <section className="production-panel production-list-panel">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">AUTOMATED ORDER ROUTING</span>
                        <h2>Staged production plans</h2>
                      </div>
                      <span className="production-panel-total">{autopilotPlans.length} planned orders</span>
                    </div>
                    <p className="production-autopilot-note">
                      Plans cover order intake, origination, paper booking, board production, printing, finishing, quality control, and packing. Paper reels, machine times, inspections, and actual production remain subject to staff confirmation and recording.
                    </p>
                    {autopilotPlans.length ? (
                      <div className="production-autopilot-plans">
                        {autopilotPlans.map((job) => {
                          const plan = job.autopilotPlan;
                          if (!plan) return null;
                          return (
                            <article className="production-autopilot-plan" key={job.id}>
                              <header className="production-autopilot-plan-heading">
                                <div>
                                  <strong>{job.jobNo || "Unnumbered"} · {job.jobName || job.customer || "Untitled job"}</strong>
                                  <small>{job.workspaceName} · {plan.status === "COMMITTED" ? `Committed ${plan.committedAt ? formatDate(plan.committedAt.slice(0, 10)) : ""}` : plan.status === "READY_FOR_REVIEW" ? "Draft · ready for review" : "Draft · needs input"}</small>
                                </div>
                                <span className="production-autopilot-route">{plan.route.join(" → ")}</span>
                              </header>
                              <div className="production-autopilot-plan-body">
                                <p><strong>Paper booking:</strong> {plan.paperGrades.length ? plan.paperGrades.join(" / ") : "Paper grades missing"}</p>
                                {plan.blockers.map((blocker) => <p className="production-autopilot-blocker" key={blocker}>{blocker}</p>)}
                                {job.flag && <p className="production-autopilot-blocker">Resolve the active job flag: {job.flag.reason}</p>}
                                <ol>
                                  {plan.steps.map((step) => (
                                    <li key={step.stage}>
                                      <strong>{step.stage}</strong><span>{step.status.replaceAll("_", " ")}</span><small>{step.details}</small>
                                    </li>
                                  ))}
                                </ol>
                                <div className="production-autopilot-plan-actions">
                                  <button className="production-text-action" onClick={() => openJob(job)} type="button">Open job details</button>
                                  {plan.status !== "COMMITTED" && canEditAutopilotWorkspace(job.workspaceId) && (
                                    <button
                                      className="production-text-action"
                                      disabled={autopilotActionJobId === job.id}
                                      onClick={() => void runAutopilotPlanAction(job, "refresh")}
                                      type="button"
                                    >
                                      {autopilotActionJobId === job.id ? "Updating…" : "Refresh preview"}
                                    </button>
                                  )}
                                  {plan.status === "READY_FOR_REVIEW" && !job.flag && canEditAutopilotWorkspace(job.workspaceId) && (
                                    <button
                                      className="production-primary-button"
                                      disabled={autopilotActionJobId === job.id}
                                      onClick={() => void runAutopilotPlanAction(job, "commit")}
                                      type="button"
                                    >
                                      {autopilotActionJobId === job.id ? "Committing…" : "Commit plan"}
                                    </button>
                                  )}
                                  {(plan.status === "NEEDS_INPUT" || job.flag) && (
                                    <span className="production-autopilot-blocker">Resolve blockers, then refresh the preview to commit.</span>
                                  )}
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="production-empty-state">
                        <h3>No autopilot plans yet</h3>
                        <p>Turn Autopilot on to create staged plans for incoming customer orders.</p>
                      </div>
                    )}
                  </section>
                </>
              ) : view === "planning" ? (
                planningWorkspaceIds.size ? (
                  <PlanningBoard
                    key={planningWorkspaceId}
                    jobs={jobs}
                    machines={machines}
                    maintenancePlans={maintenancePlans}
                    maintenanceTickets={maintenanceTickets}
                    canEdit={canEditPlanning}
                    onSaved={() => router.refresh()}
                    workspaces={workspaces.filter((workspace) =>
                      planningWorkspaceIds.has(workspace.id),
                    )}
                    preferredWorkspaceId={planningWorkspaceId}
                    schedules={schedules}
                  />
                ) : (
                  <section className="production-panel production-list-panel">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">CAPACITY & SEQUENCING</span>
                        <h2>Planning access required</h2>
                      </div>
                    </div>
                    <p className="production-chart-empty">
                      Ask your workspace administrator for planning view or edit access.
                    </p>
                  </section>
                )
              ) : view === "stations" ? (
                planningWorkspaceIds.size ? (
                  stationMachineName ? (
                    <MachineStationsViewer
                      isAdmin={isAdmin}
                      machines={machines}
                      jobs={jobs}
                      onSaved={() => router.refresh()}
                      preferredWorkspaceId={planningWorkspaceId}
                      qualityInspections={qualityInspections}
                      schedules={schedules}
                      initialMachineName={stationMachineName}
                      initialPinVerified={machineViewerPinVerified}
                      artworkVersionFormat={artworkVersionFormat}
                      workspaces={workspaces.filter((workspace) =>
                        planningWorkspaceIds.has(workspace.id),
                      )}
                    />
                  ) : (
                    <MachinePerformanceDashboard
                      machines={stationMachines}
                      schedules={stationSchedules}
                      analysisDays={stationAnalysisDays}
                      stoppages={stationStoppageRecords}
                      runTotals={stationRunTotals}
                    />
                  )
                ) : null
              ) : view === "execution" ? (
                productionWorkspaceIds.size ? (
                  <ShopFloorExecutionBoard
                    key={planningWorkspaceId}
                    onSaved={() => router.refresh()}
                    operationRuns={operationRuns}
                    workspaces={workspaces.filter((workspace) =>
                      productionWorkspaceIds.has(workspace.id),
                    )}
                    preferredWorkspaceId={planningWorkspaceId}
                    schedules={schedules}
                  />
                ) : (
                  <section className="production-panel production-list-panel">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">SHOP FLOOR</span>
                        <h2>Production access required</h2>
                      </div>
                    </div>
                    <p className="production-chart-empty">
                      Shop-floor reporting is available to members with Production access. Ask your workspace administrator to update your access.
                    </p>
                  </section>
                )
              ) : view === "quality" ? (
                productionWorkspaceIds.size ? (
                  <QualityManagementBoard
                    key={planningWorkspaceId}
                    inspections={qualityInspections}
                    jobs={jobs}
                    nonconformances={nonconformances}
                    qualityMetrics={qualityMetrics}
                    onSaved={() => router.refresh()}
                    workspaces={workspaces.filter((workspace) =>
                      productionWorkspaceIds.has(workspace.id),
                    )}
                    preferredWorkspaceId={planningWorkspaceId}
                    schedules={schedules}
                  />
                ) : (
                  <section className="production-panel production-list-panel">
                    <div className="production-panel-heading">
                      <div>
                        <span className="production-panel-kicker">QUALITY ASSURANCE</span>
                        <h2>Production access required</h2>
                      </div>
                    </div>
                    <p className="production-chart-empty">
                      Quality management is available to members with Production access. Ask your workspace administrator to update your access.
                    </p>
                  </section>
                )
              ) : view === "quotes" ? (
                <ProductionQuotesBoard
                  isAdmin={isAdmin}
                  onSaved={() => router.refresh()}
                  workspaces={quoteOrganizations}
                  preferredWorkspaceId={defaultQuoteWorkspaceId}
                  quotes={quotes}
                />
              ) : view === "procurement" ? (
                <ProcurementBoard
                  key={planningWorkspaceId}
                  materials={materials}
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) => productionWorkspaceIds.has(workspace.id))}
                  preferredWorkspaceId={planningWorkspaceId}
                  purchaseOrders={purchaseOrders}
                  suppliers={suppliers}
                />
              ) : view === "inventory" ? (
                <InventoryBoard
                  key={planningWorkspaceId}
                  jobs={jobs}
                  materials={materials}
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) => productionWorkspaceIds.has(workspace.id))}
                  preferredWorkspaceId={planningWorkspaceId}
                  stockMovements={stockMovements}
                />
              ) : view === "reels" ? (
                <PaperReelBoard
                  jobs={jobs}
                  materials={materials}
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                  paperReels={paperReels}
                  preferredWorkspaceId={planningWorkspaceId}
                  purchaseOrders={purchaseOrders}
                  reelMovements={reelMovements}
                  suppliers={suppliers}
                />
              ) : view === "warehouse" ? (
                <WarehouseDispatchBoard
                  key={`${dispatchWorkspaceId}:${defaultWarehouseUnitsPerBundle}:${defaultWarehouseBundlesPerPallet}`}
                  dispatches={dispatches}
                  jobs={jobs}
                  onSaved={() => router.refresh()}
                  canEdit={canEditDispatch}
                  workspaces={workspaces.filter((workspace) =>
                    dispatchWorkspaceIds.has(workspace.id),
                  )}
                  preferredWorkspaceId={dispatchWorkspaceId}
                  defaultUnitsPerBundle={defaultWarehouseUnitsPerBundle}
                  defaultBundlesPerPallet={defaultWarehouseBundlesPerPallet}
                  schedules={schedules}
                  warehousePallets={warehousePallets}
                />
              ) : view === "tooling" ? (
                <ToolingManagementBoard
                  key={planningWorkspaceId}
                  customers={customers}
                  jobs={jobs}
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                  preferredWorkspaceId={planningWorkspaceId}
                  tooling={tooling}
                />
              ) : view === "maintenance" ? (
                <MaintenanceBoard
                  key={planningWorkspaceId}
                  canManageMachineViewerPins={canManageMachineViewerPins}
                  machines={machines}
                  maintenancePlans={maintenancePlans}
                  maintenanceTickets={maintenanceTickets}
                  materials={materials}
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                  preferredWorkspaceId={planningWorkspaceId}
                />
              ) : view === "hr" ? (
                <ProductionHrBoard
                  canManagePayroll={canManagePayroll}
                  companyWorkspaceId={companyWorkspaceId}
                  isCompanyOwner={isCompanyOwner}
                  employees={employees}
                  leaveRequests={leaveRequests}
                  machines={machines}
                  onOpenCompanySettings={() => navigateTo("company")}
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                  preferredWorkspaceId={companyWorkspaceId || planningWorkspaceId}
                  rosterShifts={rosterShifts}
                  safetyTrainings={safetyTrainings}
                  safetyIncidents={safetyIncidents}
                />
              ) : isProductionReportView(view) ? (
                <ProductionReportsBoard
                  dispatches={dispatches}
                  invoices={invoices}
                  jobs={jobs}
                  maintenanceTickets={maintenanceTickets}
                  materials={materials}
                  nonconformances={nonconformances}
                  paperReels={paperReels}
                  purchaseOrders={purchaseOrders}
                  qualityInspections={qualityInspections}
                  quotes={quotes}
                  reportId={view}
                  reelMovements={reelMovements}
                  schedules={schedules}
                  selectedWorkspaceId={
                    workspaceFilter === "all" || productionWorkspaceIds.has(workspaceFilter)
                      ? workspaceFilter
                      : "all"
                  }
                  stockMovements={stockMovements}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                />
              ) : view === "invoicing" ? (
                <ProductionInvoiceBoard
                  key={planningWorkspaceId}
                  dispatches={dispatches}
                  invoices={invoices}
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                  preferredWorkspaceId={planningWorkspaceId}
                />
              ) : view === "credit-notes" ? (
                <ProductionInvoiceNotesBoard
                  invoices={invoices}
                  kind="credit"
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                  preferredWorkspaceId={planningWorkspaceId}
                />
              ) : view === "debit-notes" ? (
                <ProductionInvoiceNotesBoard
                  invoices={invoices}
                  kind="debit"
                  onSaved={() => router.refresh()}
                  workspaces={workspaces.filter((workspace) =>
                    productionWorkspaceIds.has(workspace.id),
                  )}
                  preferredWorkspaceId={planningWorkspaceId}
                />
              ) : (
                <section className="production-panel production-list-panel">
                  <div className="production-panel-heading">
                    <div>
                      <span className="production-panel-kicker">
                        {view === "jobs" ? "SHARED JOB REGISTER" : view === "Order Booking" ? "BOOKED ORDERS" : "WORKFLOW QUEUE"}
                      </span>
                      <h2>{view === "jobs" ? "All production jobs" : view === "Order Booking" ? "All booked orders" : `${view} queue`}</h2>
                    </div>
                    <span className="production-panel-total">
                      {view === "jobs"
                        ? filteredAllJobs.length
                        : view === "Order Booking"
                          ? filteredOrderBookings.length
                        : view === "Printing"
                          ? printingJobs.length
                          : view === "Board Production"
                            ? boardProductionJobs.length
                          : visibleJobs.filter((job) => job.workflowStage === view).length} jobs
                    </span>
                  </div>
                  {(view === "jobs" || view === "Order Booking") && (
                    <ProductionJobFilters
                      search={jobsSearch}
                      onSearchChange={setJobsSearch}
                      workflowStage={jobsWorkflowStageFilter}
                      onWorkflowStageChange={setJobsWorkflowStageFilter}
                      searchLabel={view === "Order Booking" ? "Search orders" : "Search jobs"}
                      {...(view === "Order Booking" ? {
                        deliveryDateFrom: jobsDeliveryDateFrom,
                        onDeliveryDateFromChange: setJobsDeliveryDateFrom,
                        deliveryDateTo: jobsDeliveryDateTo,
                        onDeliveryDateToChange: setJobsDeliveryDateTo,
                      } : {})}
                    />
                  )}
                  <JobTable
                    jobs={view === "jobs"
                      ? filteredAllJobs
                      : view === "Order Booking"
                        ? filteredOrderBookings
                      : view === "Printing"
                        ? printingJobs
                        : view === "Board Production"
                          ? boardProductionJobs
                          : visibleJobs.filter((job) => job.workflowStage === view)}
                    onOpen={openJob}
                    actionLabel={view === "Order Booking"
                      ? "Open order"
                      : view === "Printing"
                        ? "Open printing job"
                        : "Open job"}
                    numberLabel={view === "Order Booking" ? "Order no." : "Job sheet no."}
                    emptyHeading={view === "Order Booking"
                      ? hasActiveJobsFilter ? "No matching orders" : "No booked orders"
                      : view === "jobs"
                        ? hasActiveJobsFilter ? "No matching jobs" : "No production jobs yet"
                        : undefined}
                    emptyDescription={view === "Order Booking"
                      ? hasActiveJobsFilter
                        ? "Try changing your search or filters."
                        : "Orders booked for your workspaces will appear here."
                      : view === "jobs"
                        ? hasActiveJobsFilter
                          ? "Try changing your search or filters."
                          : "Orders appear here after they move beyond Order Booking."
                      : undefined}
                    canOpenJobSheet={view === "Order Booking" || canManageJobs}
                    canOpenJobSheetForJob={(job) =>
                      view === "Order Booking" || productionWorkspaceIds.has(job.workspaceId)
                    }
                    showWorkspace={view !== "jobs"}
                    showPrintingMachine={view === "Printing"}
                    printingMachineForJob={printingMachineForJob}
                    canResolveJobFlag={(job) => productionWorkspaceIds.has(job.workspaceId)}
                    onFlagChanged={() => router.refresh()}
                  />
                </section>
              )}
            </div>
          )}
        </main>
      </div>
      <OrderBookingDialog
        cartonTypes={cartonTypes}
        defaultWorkspaceId={defaultOrderBookingWorkspaceId}
        onBooked={() => router.refresh()}
        onClose={() => setIsBookingOrder(false)}
        open={isBookingOrder}
        workspaces={orderBookingOrganizations}
      />
      <CreateProductionItemDialog
        cartonTypes={cartonTypes}
        defaultWorkspaceId={defaultOrderBookingWorkspaceId}
        onClose={() => setIsCreatingProduct(false)}
        onCreated={(item) => {
          setProductCreationStatus(`${item.name} created with code ${item.itemCode}.`);
          setIsCreatingProduct(false);
          router.refresh();
        }}
        open={isCreatingProduct}
        workspaces={productOrganizations}
      />
      <CreateProductionCustomerDialog
        customer={editingCustomer ?? undefined}
        defaultWorkspaceId={defaultOrderBookingWorkspaceId}
        onClose={() => {
          setIsCreatingCustomer(false);
          setEditingCustomer(null);
        }}
        onCreated={(customer) => {
          setCustomerCreationStatus(
            editingCustomer
              ? `${customer.name} updated in the shared catalog.`
              : `${customer.name} added to the shared catalog.`,
          );
          setIsCreatingCustomer(false);
          setEditingCustomer(null);
          router.refresh();
        }}
        open={isCreatingCustomer || Boolean(editingCustomer)}
        workspaces={productOrganizations}
      />
      <ArtworkHistoryDialog
        artworkVersionFormat={artworkVersionFormat}
        job={artworkHistoryJob}
        onClose={() => setArtworkHistoryJob(null)}
        onUploadRevision={uploadRevisionFromHistory}
      />
    </div>
  );
}

type ProductionPayrollEmployee = {
  id: string;
  employeeNo: string;
  name: string;
  department: string;
  status: string;
  payrollConfigured: boolean;
  monthlyBasicSalary: number;
  monthlyTaxableAllowances: number;
};

type ProductionPayrollLine = {
  id: string;
  employeeNo: string;
  employeeName: string;
  department: string;
  basicSalary: number;
  taxableAllowances: number;
  grossPay: number;
  nssfEmployee: number;
  nssfEmployer: number;
  shif: number;
  housingLevyEmployee: number;
  housingLevyEmployer: number;
  taxablePay: number;
  paye: number;
  netPay: number;
};

type ProductionPayrollRun = {
  id: string;
  period: string;
  rulesVersion: string;
  createdAt: string;
  lines: ProductionPayrollLine[];
};

type ProductionPayrollData = {
  employees: ProductionPayrollEmployee[];
  runs: ProductionPayrollRun[];
};

function isProductionPayrollEmployee(value: unknown): value is ProductionPayrollEmployee {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.employeeNo === "string" &&
    typeof value.name === "string" &&
    typeof value.department === "string" &&
    typeof value.status === "string" &&
    typeof value.payrollConfigured === "boolean" &&
    typeof value.monthlyBasicSalary === "number" &&
    typeof value.monthlyTaxableAllowances === "number";
}

function isProductionPayrollLine(value: unknown): value is ProductionPayrollLine {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.employeeNo === "string" &&
    typeof value.employeeName === "string" &&
    typeof value.department === "string" &&
    typeof value.basicSalary === "number" &&
    typeof value.taxableAllowances === "number" &&
    typeof value.grossPay === "number" &&
    typeof value.nssfEmployee === "number" &&
    typeof value.nssfEmployer === "number" &&
    typeof value.shif === "number" &&
    typeof value.housingLevyEmployee === "number" &&
    typeof value.housingLevyEmployer === "number" &&
    typeof value.taxablePay === "number" &&
    typeof value.paye === "number" &&
    typeof value.netPay === "number";
}

function isProductionPayrollRun(value: unknown): value is ProductionPayrollRun {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.period === "string" &&
    typeof value.rulesVersion === "string" &&
    typeof value.createdAt === "string" &&
    Array.isArray(value.lines) &&
    value.lines.every(isProductionPayrollLine);
}

function parseProductionPayrollData(value: Record<string, unknown>): ProductionPayrollData {
  if (
    !Array.isArray(value.employees) ||
    !value.employees.every(isProductionPayrollEmployee) ||
    !Array.isArray(value.runs) ||
    !value.runs.every(isProductionPayrollRun)
  ) {
    throw new Error("The server returned invalid payroll data.");
  }
  return { employees: value.employees, runs: value.runs };
}

function productionMoney(value: number): string {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(value);
}

function ProductionPayrollPanel({
  workspaceId,
}: {
  workspaceId: string;
}) {
  const [data, setData] = useState<ProductionPayrollData | null>(null);
  const [period, setPeriod] = useState(() => dateKey(new Date()).slice(0, 7));
  const [selectedRunId, setSelectedRunId] = useState("");
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const fetchPayrollData = useCallback(async () => {
    const response = await requestProductionJson(
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/payroll`,
      { method: "GET" },
    );
    return parseProductionPayrollData(response);
  }, [workspaceId]);

  useEffect(() => {
    let active = true;
    void fetchPayrollData()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setMessage(error instanceof Error ? error.message : String(error));
          setHasError(true);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchPayrollData]);

  const saveCompensation = async (
    event: FormEvent<HTMLFormElement>,
    employeeId: string,
  ) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const monthlyBasicSalary = Number(values.get("monthlyBasicSalary"));
    const monthlyTaxableAllowances = Number(values.get("monthlyTaxableAllowances"));
    setIsSaving(true);
    setMessage("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/employees/${encodeURIComponent(employeeId)}/compensation`,
        {
          method: "PATCH",
          body: JSON.stringify({ monthlyBasicSalary, monthlyTaxableAllowances }),
        },
      );
      setData(await fetchPayrollData());
      setMessage("Compensation saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const createPayrollRun = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setMessage("");
    setHasError(false);
    try {
      const response = await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/payroll`,
        {
          method: "POST",
          body: JSON.stringify({ period }),
        },
      );
      if (!isRecord(response.payrollRun) || typeof response.payrollRun.id !== "string") {
        throw new Error("The server returned an invalid payroll run.");
      }
      const runId = response.payrollRun.id;
      setData(await fetchPayrollData());
      setSelectedRunId(runId);
      setMessage(`Payroll run saved for ${period}. Saved runs cannot be recalculated.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const selectedRun = data?.runs.find((run) => run.id === selectedRunId) ??
    data?.runs[0] ??
    null;
  const totalGrossPay = selectedRun?.lines.reduce((total, line) => total + line.grossPay, 0) ?? 0;
  const totalNetPay = selectedRun?.lines.reduce((total, line) => total + line.netPay, 0) ?? 0;
  const totalEmployerContributions = selectedRun?.lines.reduce(
    (total, line) => total + line.nssfEmployer + line.housingLevyEmployer,
    0,
  ) ?? 0;

  return (
    <section className="production-panel production-hr-section" id="hr-payroll">
      <div className="production-panel-heading">
        <div>
          <span className="production-panel-kicker">PAYROLL &amp; STATUTORY DEDUCTIONS</span>
          <h2>Kenya monthly payroll</h2>
        </div>
        <span className="production-panel-total">{data?.runs.length ?? 0} saved runs</span>
      </div>
      <p className="production-reel-explainer">
        Set basic salary and taxable cash allowances; every active employee must have compensation saved before a run can be generated. Runs snapshot the inputs and rules used; they are immutable and one run is allowed per month.
        Calculations assume resident employees and do not include non-cash benefits, individual insurance relief, additional pension or mortgage deductions, or attendance-based proration. Verify totals before filing or remitting.
      </p>
      <p className="production-reel-explainer">
        Defaults: progressive PAYE bands with KES 2,400 resident relief; NSSF at 6% up to KES 108,000 pensionable pay; SHIF at 2.75% (KES 300 minimum); and employee/employer housing levy at 1.5% of gross pay. See{" "}
        <a href="https://www.kra.go.ke/individual/filing-paying/types-of-taxes/paye" rel="noreferrer" target="_blank">
          KRA PAYE guidance
        </a>
        . Update the versioned defaults in the payroll rules module when legislation changes.
      </p>
      {message && (
        <p
          className={hasError ? "production-order-booking-error" : "production-order-booking-status"}
          role={hasError ? "alert" : "status"}
        >
          {message}
        </p>
      )}
      {isLoading ? (
        <p className="production-chart-empty">Loading payroll data…</p>
      ) : (
        <>
          <div className="production-panel-heading">
            <h3>Employee compensation</h3>
            <span className="production-panel-total">{data?.employees.length ?? 0} employees</span>
          </div>
          {data?.employees.length ? (
            <div className="production-hr-shifts">
              {data.employees.map((employee) => (
                <article className="production-hr-shift" key={`${employee.id}:${employee.monthlyBasicSalary}:${employee.monthlyTaxableAllowances}`}>
                  <div className="production-panel-heading">
                    <div>
                      <h3>{employee.name} <span>· {employee.employeeNo}</span></h3>
                      <p>
                        {employee.department} · {employee.status} · {employee.payrollConfigured ? "Compensation configured" : "Compensation required"}
                      </p>
                    </div>
                    <span className="production-panel-total">
                      Gross {productionMoney(employee.monthlyBasicSalary + employee.monthlyTaxableAllowances)}
                    </span>
                  </div>
                  <form
                    className="production-reel-form production-hr-form"
                    onSubmit={(event) => saveCompensation(event, employee.id)}
                  >
                    <label>
                      <span>Monthly basic salary (KES)</span>
                      <input
                        name="monthlyBasicSalary"
                        type="number"
                        min="0"
                        max="1000000000"
                        step="1"
                        defaultValue={employee.monthlyBasicSalary}
                        required
                      />
                    </label>
                    <label>
                      <span>Taxable allowances (KES)</span>
                      <input
                        name="monthlyTaxableAllowances"
                        type="number"
                        min="0"
                        max="1000000000"
                        step="1"
                        defaultValue={employee.monthlyTaxableAllowances}
                        required
                      />
                    </label>
                    <button className="production-primary-button" disabled={isSaving} type="submit">
                      Save compensation
                    </button>
                  </form>
                </article>
              ))}
            </div>
          ) : (
            <p className="production-chart-empty">Add employees before setting compensation.</p>
          )}

          <form className="production-reel-form production-hr-form production-payroll-run-form" onSubmit={createPayrollRun}>
            <label>
              <span>Payroll month</span>
              <input
                type="month"
                value={period}
                onChange={(event) => setPeriod(event.target.value)}
                required
              />
            </label>
            <button
              className="production-primary-button"
              disabled={
                isSaving ||
                !data?.employees.some((employee) => employee.status === "ACTIVE") ||
                Boolean(data?.employees.some((employee) =>
                  employee.status === "ACTIVE" && !employee.payrollConfigured,
                ))
              }
              type="submit"
            >
              Generate saved payroll run
            </button>
          </form>

          {selectedRun && (
            <>
              <div className="production-hr-metrics">
                <div><strong>{productionMoney(totalGrossPay)}</strong><span>Gross pay · {selectedRun.period}</span></div>
                <div><strong>{productionMoney(totalNetPay)}</strong><span>Employee net pay</span></div>
                <div><strong>{productionMoney(totalEmployerContributions)}</strong><span>Employer NSSF + housing levy</span></div>
              </div>
              <div className="production-panel-heading">
                <div>
                  <h3>Saved payroll details</h3>
                  <p>Generated {new Date(selectedRun.createdAt).toLocaleString()} · rules {selectedRun.rulesVersion}</p>
                </div>
                {data && data.runs.length > 1 && (
                  <label className="production-hr-workspace">
                    <span>Saved month</span>
                    <select
                      value={selectedRun.id}
                      onChange={(event) => setSelectedRunId(event.target.value)}
                    >
                      {data.runs.map((run) => (
                        <option key={run.id} value={run.id}>{run.period}</option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <div className="production-table-scroll">
                <table className="production-data-table">
                  <thead>
                    <tr>
                      <th>Employee</th><th>Gross</th><th>NSSF</th><th>SHIF</th>
                      <th>Housing levy</th><th>PAYE</th><th>Net pay</th>
                      <th>Employer NSSF + levy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedRun.lines.map((line) => (
                      <tr key={line.id}>
                        <td><strong>{line.employeeNo}</strong><small>{line.employeeName} · {line.department}</small></td>
                        <td>{productionMoney(line.grossPay)}</td>
                        <td>{productionMoney(line.nssfEmployee)}</td>
                        <td>{productionMoney(line.shif)}</td>
                        <td>{productionMoney(line.housingLevyEmployee)}</td>
                        <td>{productionMoney(line.paye)}</td>
                        <td><strong>{productionMoney(line.netPay)}</strong></td>
                        <td>{productionMoney(line.nssfEmployer + line.housingLevyEmployer)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function ProductionHrBoard({
  canManagePayroll,
  companyWorkspaceId,
  isCompanyOwner,
  workspaces,
  preferredWorkspaceId,
  machines,
  onOpenCompanySettings,
  employees,
  rosterShifts,
  leaveRequests,
  safetyTrainings,
  safetyIncidents,
  onSaved,
}: {
  canManagePayroll: boolean;
  companyWorkspaceId: string;
  isCompanyOwner: boolean;
  workspaces: ProductionDashboardWorkspace[];
  preferredWorkspaceId: string;
  machines: ProductionDashboardMachine[];
  onOpenCompanySettings: () => void;
  employees: ProductionDashboardEmployee[];
  rosterShifts: ProductionDashboardShift[];
  leaveRequests: ProductionDashboardLeaveRequest[];
  safetyTrainings: ProductionDashboardSafetyTraining[];
  safetyIncidents: ProductionDashboardSafetyIncident[];
  onSaved: () => void;
}) {
  const [workspaceId, setWorkspaceId] = useState(
    workspaces.some((workspace) => workspace.id === preferredWorkspaceId)
      ? preferredWorkspaceId
      : workspaces[0]?.id ?? "",
  );
  const workspace = workspaces.find((candidate) => candidate.id === workspaceId);
  const employeeMachines = machines.filter(
    (machine) => machine.workspaceId === workspaceId && machine.status === "ACTIVE",
  );
  const employeeNumberPreview = workspace
    ? formatProductionEmployeeNumber(workspace.name, workspace.employeeNumberNext)
    : "";
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState("ACTIVE");
  const orgEmployees = employees.filter((employee) => employee.workspaceId === workspaceId);
  const activeEmployees = orgEmployees.filter((employee) => employee.status === "ACTIVE");
  const visibleEmployees = orgEmployees.filter((employee) =>
    employeeStatusFilter === "ALL" || employee.status === employeeStatusFilter,
  );
  const orgShifts = rosterShifts.filter((shift) => shift.workspaceId === workspaceId);
  const orgLeaveRequests = leaveRequests.filter((request) => request.workspaceId === workspaceId);
  const orgTrainings = safetyTrainings.filter((training) => training.workspaceId === workspaceId);
  const orgIncidents = safetyIncidents.filter((incident) => incident.workspaceId === workspaceId);
  const openLeaveCount = orgLeaveRequests.filter((request) => request.status === "PENDING").length;
  const todayKey = dateKey(new Date());
  const trainingDueCutoff = new Date();
  trainingDueCutoff.setDate(trainingDueCutoff.getDate() + 30);
  const trainingDueCutoffKey = dateKey(trainingDueCutoff);
  const expiringTrainingCount = orgTrainings.filter((training) =>
    training.expiresAt &&
    training.expiresAt.slice(0, 10) <= trainingDueCutoffKey,
  ).length;
  const openIncidentCount = orgIncidents.filter((incident) => incident.status !== "CLOSED").length;
  const seriousIncidentCount = orgIncidents.filter((incident) =>
    incident.status !== "CLOSED" &&
    (incident.severity === "HIGH" || incident.severity === "CRITICAL"),
  ).length;

  const submitJson = async (
    event: FormEvent<HTMLFormElement>,
    endpoint: string,
    body: Record<string, string>,
    success: string,
  ) => {
    event.preventDefault();
    const form = event.currentTarget;
    setIsSaving(true);
    setMessage("");
    setHasError(false);
    try {
      await requestProductionJson(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      form.reset();
      notifyToast(success);
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const addEmployee = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    return submitJson(
      event,
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/employees`,
      {
        name: String(data.get("name") ?? ""),
      nationalId: String(data.get("nationalId") ?? ""),
      dateOfBirth: String(data.get("dateOfBirth") ?? ""),
      address: String(data.get("address") ?? ""),
      nextOfKinName: String(data.get("nextOfKinName") ?? ""),
      nextOfKinRelationship: String(data.get("nextOfKinRelationship") ?? ""),
      nextOfKinPhone: String(data.get("nextOfKinPhone") ?? ""),
        department: String(data.get("department") ?? ""),
        jobTitle: String(data.get("jobTitle") ?? ""),
      machineId: String(data.get("machineId") ?? ""),
      workArea: String(data.get("workArea") ?? ""),
        hiredAt: String(data.get("hiredAt") ?? ""),
      },
      "Employee added to the register.",
    );
  };

  const toggleEmployeeStatus = async (employee: ProductionDashboardEmployee) => {
    const status = employee.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setIsSaving(true);
    setMessage("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/employees/${encodeURIComponent(employee.id)}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
      );
      notifyToast(`Employee marked ${status.toLowerCase()}.`);
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const createShift = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    return submitJson(
      event,
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/shifts`,
      {
        employeeId: String(data.get("employeeId") ?? ""),
        shiftName: String(data.get("shiftName") ?? ""),
        workCenter: String(data.get("workCenter") ?? ""),
        startsAt: new Date(String(data.get("startsAt"))).toISOString(),
        endsAt: new Date(String(data.get("endsAt"))).toISOString(),
        breakMinutes: String(data.get("breakMinutes") ?? "0"),
        notes: String(data.get("notes") ?? ""),
      },
      "Roster shift scheduled.",
    );
  };

  const recordAttendance = async (
    event: FormEvent<HTMLFormElement>,
    shift: ProductionDashboardShift,
  ) => {
    const data = new FormData(event.currentTarget);
    const clockIn = String(data.get("clockedInAt") ?? "");
    const clockOut = String(data.get("clockedOutAt") ?? "");
    return submitJson(
      event,
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/shifts/${encodeURIComponent(shift.id)}/attendance`,
      {
        clockedInAt: new Date(clockIn).toISOString(),
        clockedOutAt: clockOut ? new Date(clockOut).toISOString() : "",
        overtimeMinutes: String(data.get("overtimeMinutes") ?? "0"),
        notes: String(data.get("notes") ?? ""),
      },
      "Attendance recorded.",
    );
  };

  const closeAttendance = async (
    event: FormEvent<HTMLFormElement>,
    shift: ProductionDashboardShift,
  ) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setIsSaving(true);
    setMessage("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/shifts/${encodeURIComponent(shift.id)}/attendance`,
        {
          method: "PATCH",
          body: JSON.stringify({
            clockedOutAt: new Date(String(data.get("clockedOutAt"))).toISOString(),
            overtimeMinutes: String(data.get("overtimeMinutes") ?? "0"),
            notes: String(data.get("notes") ?? ""),
          }),
        },
      );
      notifyToast("Attendance clock-out recorded.");
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const requestLeave = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    return submitJson(
      event,
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/leave-requests`,
      {
        employeeId: String(data.get("employeeId") ?? ""),
        leaveType: String(data.get("leaveType") ?? "ANNUAL"),
        startsAt: String(data.get("startsAt") ?? ""),
        endsAt: String(data.get("endsAt") ?? ""),
        reason: String(data.get("reason") ?? ""),
      },
      "Leave request submitted for review.",
    );
  };

  const reviewLeave = async (event: FormEvent<HTMLFormElement>, request: ProductionDashboardLeaveRequest) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const status = submitter instanceof HTMLButtonElement ? submitter.value : "";
    setIsSaving(true);
    setMessage("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/leave-requests/${encodeURIComponent(request.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            reviewNotes: String(data.get("reviewNotes") ?? ""),
          }),
        },
      );
      notifyToast(`Leave request ${status.toLowerCase()}.`);
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const addTraining = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    return submitJson(
      event,
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/trainings`,
      {
        employeeId: String(data.get("employeeId") ?? ""),
        trainingName: String(data.get("trainingName") ?? ""),
        provider: String(data.get("provider") ?? ""),
        completedAt: String(data.get("completedAt") ?? ""),
        expiresAt: String(data.get("expiresAt") ?? ""),
        notes: String(data.get("notes") ?? ""),
      },
      "Safety training record saved.",
    );
  };

  const reportSafetyIncident = (event: FormEvent<HTMLFormElement>) => {
    const data = new FormData(event.currentTarget);
    const occurredAt = String(data.get("occurredAt") ?? "");
    return submitJson(
      event,
      `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/safety-incidents`,
      {
        employeeId: String(data.get("employeeId") ?? ""),
        incidentType: String(data.get("incidentType") ?? ""),
        severity: String(data.get("severity") ?? ""),
        title: String(data.get("title") ?? ""),
        occurredAt: occurredAt ? new Date(occurredAt).toISOString() : "",
        location: String(data.get("location") ?? ""),
        description: String(data.get("description") ?? ""),
        immediateAction: String(data.get("immediateAction") ?? ""),
      },
      "Safety incident reported and added to the register.",
    );
  };

  const updateSafetyIncident = async (
    event: FormEvent<HTMLFormElement>,
    incident: ProductionDashboardSafetyIncident,
  ) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const status = submitter instanceof HTMLButtonElement ? submitter.value : "";
    setIsSaving(true);
    setMessage("");
    setHasError(false);
    try {
      await requestProductionJson(
        `/api/production/workspaces/${encodeURIComponent(workspaceId)}/hr/safety-incidents/${encodeURIComponent(incident.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            investigationNotes: String(data.get("investigationNotes") ?? ""),
            correctiveAction: String(data.get("correctiveAction") ?? ""),
          }),
        },
      );
      notifyToast(status === "CLOSED" ? "Safety incident closed." : "Investigation updated.");
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="production-board-stack production-hr-board">
      <section className="production-panel production-hr-overview">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">PEOPLE OPERATIONS</span>
            <h2>People &amp; safety operations</h2>
            <p className="production-hr-overview-copy">
              A live view of workforce activity, compliance, and safety follow-up.
            </p>
          </div>
          {companyWorkspaceId || workspaces.length === 1 ? (
            <div className="production-hr-workspace">
              <span>{companyWorkspaceId ? "Company workspace" : "Production workspace"}</span>
              <strong>{workspace?.name ?? "Company workspace"}</strong>
            </div>
          ) : workspaces.length > 1 ? (
            <label className="production-hr-workspace">
              <span>Production workspace</span>
              <select
                aria-label="Production workspace"
                onChange={(event) => setWorkspaceId(event.target.value)}
                value={workspaceId}
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
                ))}
              </select>
            </label>
            ) : null}
        </div>
        {message && (
          <p className={hasError ? "production-order-booking-error" : "production-order-booking-status"} role={hasError ? "alert" : "status"}>
            {message}
          </p>
        )}
        <div className="production-hr-metrics">
          <div className="is-neutral">
            <span className="production-hr-metric-icon" aria-hidden="true"><FiUsers /></span>
            <strong>{activeEmployees.length}</strong><span>Active employees</span>
          </div>
          <div className="is-neutral">
            <span className="production-hr-metric-icon" aria-hidden="true"><FiCalendar /></span>
            <strong>{orgShifts.length}</strong><span>Rostered shifts</span>
          </div>
          <div className={openLeaveCount ? "is-warning" : "is-neutral"}>
            <span className="production-hr-metric-icon" aria-hidden="true"><FiClock /></span>
            <strong>{openLeaveCount}</strong><span>Leave awaiting review</span>
          </div>
          <div className={expiringTrainingCount ? "is-warning" : "is-neutral"}>
            <span className="production-hr-metric-icon" aria-hidden="true"><FiCheckCircle /></span>
            <strong>{expiringTrainingCount}</strong><span>Training expired / due in 30 days</span>
          </div>
          <div className={openIncidentCount ? "is-warning" : "is-neutral"}>
            <span className="production-hr-metric-icon" aria-hidden="true"><FiAlertTriangle /></span>
            <strong>{openIncidentCount}</strong><span>Open safety incidents</span>
          </div>
          <div className={seriousIncidentCount ? "is-danger" : "is-neutral"}>
            <span className="production-hr-metric-icon" aria-hidden="true"><FiActivity /></span>
            <strong>{seriousIncidentCount}</strong><span>High / critical incidents</span>
          </div>
        </div>
      </section>

      <nav className="production-hr-section-nav" aria-label="HR and safety sections">
        <a href="#hr-employees"><FiUsers aria-hidden="true" /> Employees</a>
        <a href="#hr-shifts"><FiCalendar aria-hidden="true" /> Shifts</a>
        <a href="#hr-leave"><FiClock aria-hidden="true" /> Leave</a>
        {canManagePayroll && <a href="#hr-payroll"><FiDollarSign aria-hidden="true" /> Payroll</a>}
        <a href="#hr-training"><FiCheckCircle aria-hidden="true" /> Training</a>
        <a href="#hr-incidents"><FiAlertTriangle aria-hidden="true" /> Incidents</a>
      </nav>

      <section className="production-panel production-hr-section" id="hr-employees">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">EMPLOYEE REGISTER</span>
            <h2>Employees</h2>
          </div>
          <label className="production-hr-workspace">
            <span>Show employees</span>
            <select
              aria-label="Filter employees by status"
              onChange={(event) => setEmployeeStatusFilter(event.target.value)}
              value={employeeStatusFilter}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ALL">All</option>
            </select>
          </label>
        </div>
        <form className="production-reel-form production-hr-form" onSubmit={addEmployee}>
          <div className="production-hr-employee-number-preview">
            <span>Employee number (automatic)</span>
            <strong>{employeeNumberPreview}</strong>
            <small>Generated from the company name and configured sequence.</small>
          </div>
          {workspace && (!workspace.hrDepartments.length || !workspace.hrJobTitles.length || !workspace.hrWorkAreas.length) && (
            <p className="production-hr-configuration-warning">
              Configure department, job title, and work area options{" "}
              {isCompanyOwner ? (
                <>
                  in{" "}
                  <button
                    className="production-hr-configuration-link"
                    onClick={onOpenCompanySettings}
                    type="button"
                  >
                    Company settings
                  </button>
                </>
              ) : (
                "with the company owner"
              )}{" "}
              before adding employees.
            </p>
          )}
          <label><span>Full name</span><input name="name" required maxLength={120} autoComplete="name" /></label>
          <label><span>National ID</span><input name="nationalId" required maxLength={50} autoComplete="off" /></label>
          <label><span>Date of birth</span><input name="dateOfBirth" type="date" required autoComplete="bday" /></label>
          <label className="production-hr-wide"><span>Residential address</span><textarea name="address" required maxLength={500} rows={2} autoComplete="street-address" /></label>
          <label><span>Next of kin name</span><input name="nextOfKinName" required maxLength={120} /></label>
          <label><span>Next of kin relationship</span><input name="nextOfKinRelationship" required maxLength={80} /></label>
          <label><span>Next of kin phone</span><input name="nextOfKinPhone" required maxLength={40} type="tel" autoComplete="tel" /></label>
          <label>
            <span>Department</span>
            <select name="department" required defaultValue="" disabled={!workspace?.hrDepartments.length}>
              <option value="" disabled>{workspace?.hrDepartments.length ? "Select department" : "Configure departments first"}</option>
              {workspace?.hrDepartments.map((department) => <option key={department} value={department}>{department}</option>)}
            </select>
          </label>
          <label>
            <span>Job title</span>
            <select name="jobTitle" required defaultValue="" disabled={!workspace?.hrJobTitles.length}>
              <option value="" disabled>{workspace?.hrJobTitles.length ? "Select job title" : "Configure job titles first"}</option>
              {workspace?.hrJobTitles.map((jobTitle) => <option key={jobTitle} value={jobTitle}>{jobTitle}</option>)}
            </select>
          </label>
          <label>
            <span>Machine assignment</span>
            <select name="machineId" defaultValue="">
              <option value="">No machine assigned</option>
              {employeeMachines.map((machine) => (
                <option key={machine.id} value={machine.id}>{machine.machineNo} · {machine.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Work area</span>
            <select name="workArea" required defaultValue="" disabled={!workspace?.hrWorkAreas.length}>
              <option value="" disabled>{workspace?.hrWorkAreas.length ? "Select work area" : "Configure work areas first"}</option>
              {workspace?.hrWorkAreas.map((workArea) => <option key={workArea} value={workArea}>{workArea}</option>)}
            </select>
          </label>
          <label><span>Hire date</span><input name="hiredAt" type="date" required /></label>
          <button
            className="production-primary-button"
            disabled={
              !workspaceId ||
              isSaving ||
              !workspace?.hrDepartments.length ||
              !workspace.hrJobTitles.length ||
              !workspace.hrWorkAreas.length
            }
            type="submit"
          >
            Add employee
          </button>
        </form>
        {visibleEmployees.length ? (
          <div className="production-table-scroll production-hr-employee-table-scroll">
            <table
              aria-label={companyWorkspaceId ? "Employees in company workspace" : "Employees in selected workspace"}
              className="production-hr-employee-table"
            >
              <thead><tr><th>Employee</th><th>Department</th><th>Position</th><th>Machine</th><th>Work area</th><th>Hire date</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>{visibleEmployees.map((employee) => (
                <tr key={employee.id}>
                  <td>
                    <div className="production-hr-employee-identity">
                      <span aria-hidden="true" className="production-hr-employee-avatar">
                        {employee.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("")}
                      </span>
                      <span className="production-hr-employee-name">
                        <strong>{employee.name}</strong>
                        <small>{employee.employeeNo}</small>
                      </span>
                    </div>
                  </td>
                  <td>{employee.department}</td>
                  <td>{employee.jobTitle}</td>
                  <td>{employee.machineLabel || "—"}</td>
                  <td>{employee.workArea}</td>
                  <td>{dateOnlyLabel(employee.hiredAt)}</td>
                  <td>
                    <span className={`production-hr-employee-status is-${employee.status.toLowerCase()}`}>
                      <span aria-hidden="true" />
                      {employee.status === "ACTIVE" ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button
                      className="production-table-action production-hr-employee-action"
                      disabled={isSaving}
                      onClick={() => void toggleEmployeeStatus(employee)}
                      type="button"
                    >
                      {employee.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="production-hr-employee-empty">{orgEmployees.length
          ? `No ${employeeStatusFilter === "ALL" ? "" : `${employeeStatusFilter.toLowerCase()} `}employees to show.`
          : companyWorkspaceId
            ? "No employees in this company workspace yet."
            : "No employees in this workspace yet."}</p>}
      </section>

      {canManagePayroll && workspaceId && (
        <ProductionPayrollPanel key={workspaceId} workspaceId={workspaceId} />
      )}

      <section className="production-panel production-hr-section" id="hr-shifts">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">ROSTER &amp; TIME CAPTURE</span>
            <h2>Shift roster and attendance</h2>
          </div>
          <span className="production-panel-total">{orgShifts.length} shifts</span>
        </div>
        <form className="production-reel-form production-hr-form" onSubmit={createShift}>
          <label>
            <span>Employee</span>
            <select name="employeeId" required defaultValue="">
              <option value="" disabled>Select employee</option>
              {activeEmployees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeNo} · {employee.name}</option>)}
            </select>
          </label>
          <label><span>Shift name</span><input name="shiftName" required maxLength={80} placeholder="Day shift" /></label>
          <label><span>Work center</span><input name="workCenter" required maxLength={80} /></label>
          <label><span>Starts</span><input name="startsAt" type="datetime-local" required /></label>
          <label><span>Ends</span><input name="endsAt" type="datetime-local" required /></label>
          <label><span>Break (minutes)</span><input name="breakMinutes" type="number" min="0" max="600" defaultValue="0" required /></label>
          <label className="production-hr-wide"><span>Roster notes</span><input name="notes" maxLength={500} /></label>
          <button className="production-primary-button" disabled={!activeEmployees.length || isSaving} type="submit">Schedule shift</button>
        </form>
        {orgShifts.length ? (
          <div className="production-hr-shifts">
            {orgShifts.map((shift) => (
              <article className="production-hr-shift" key={shift.id}>
                <div className="production-panel-heading">
                  <div>
                    <h3>{shift.employee.name} <span>· {shift.employee.employeeNo}</span></h3>
                    <p>{shift.shiftName} · {shift.workCenter} · {shift.employee.department}</p>
                  </div>
                  <span className="production-panel-total">{shift.status}</span>
                </div>
                <p className="production-reel-explainer">
                  {new Date(shift.startsAt).toLocaleString()} – {new Date(shift.endsAt).toLocaleString()} · {shift.breakMinutes} min break
                </p>
                {!shift.attendance ? (
                  <form className="production-reel-form production-hr-form" onSubmit={(event) => recordAttendance(event, shift)}>
                    <label><span>Clock in</span><input name="clockedInAt" type="datetime-local" defaultValue={localDateTimeValue(shift.startsAt)} required /></label>
                    <label><span>Clock out (optional)</span><input name="clockedOutAt" type="datetime-local" /></label>
                    <label><span>Overtime minutes</span><input name="overtimeMinutes" type="number" min="0" max="1440" defaultValue="0" required /></label>
                    <label className="production-hr-wide"><span>Attendance notes</span><input name="notes" maxLength={500} /></label>
                    <button className="production-primary-button" disabled={isSaving} type="submit">Record attendance</button>
                  </form>
                ) : (
                  <div className="production-hr-attendance">
                    <p>
                      Clocked in {new Date(shift.attendance.clockedInAt).toLocaleString()}
                      {shift.attendance.clockedOutAt && <> · out {new Date(shift.attendance.clockedOutAt).toLocaleString()}</>}
                      {" · "}{shift.attendance.overtimeMinutes} overtime minutes
                    </p>
                    {shift.attendance.notes && <p>{shift.attendance.notes}</p>}
                    {!shift.attendance.clockedOutAt && (
                      <form className="production-reel-form production-hr-form" onSubmit={(event) => closeAttendance(event, shift)}>
                        <label><span>Clock out</span><input name="clockedOutAt" type="datetime-local" defaultValue={localDateTimeValue()} required /></label>
                        <label><span>Overtime minutes</span><input name="overtimeMinutes" type="number" min="0" max="1440" defaultValue={String(shift.attendance.overtimeMinutes)} required /></label>
                        <label className="production-hr-wide"><span>Attendance notes</span><input name="notes" maxLength={500} defaultValue={shift.attendance.notes} /></label>
                        <button className="production-primary-button" disabled={isSaving} type="submit">Close attendance</button>
                      </form>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : <p className="production-chart-empty">No roster shifts scheduled.</p>}
      </section>

      <section className="production-panel production-hr-section" id="hr-leave">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">LEAVE MANAGEMENT</span>
            <h2>Leave requests</h2>
          </div>
          <span className="production-panel-total">{openLeaveCount} pending</span>
        </div>
        <form className="production-reel-form production-hr-form" onSubmit={requestLeave}>
          <label>
            <span>Employee</span>
            <select name="employeeId" required defaultValue="">
              <option value="" disabled>Select employee</option>
              {activeEmployees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeNo} · {employee.name}</option>)}
            </select>
          </label>
          <label><span>Leave type</span><select name="leaveType">{PRODUCTION_LEAVE_TYPES.map((type) => <option value={type} key={type}>{type}</option>)}</select></label>
          <label><span>Start date</span><input name="startsAt" type="date" required /></label>
          <label><span>End date</span><input name="endsAt" type="date" required /></label>
          <label className="production-hr-wide"><span>Reason</span><input name="reason" required maxLength={1000} /></label>
          <button className="production-primary-button" disabled={!activeEmployees.length || isSaving} type="submit">Submit leave request</button>
        </form>
        {orgLeaveRequests.length ? (
          <div className="production-hr-shifts">
            {orgLeaveRequests.map((request) => (
              <article className="production-hr-shift" key={request.id}>
                <div className="production-panel-heading">
                  <div>
                    <h3>{request.employee.name} <span>· {request.employee.employeeNo}</span></h3>
                    <p>{request.leaveType} · {dateOnlyLabel(request.startsAt)} – {dateOnlyLabel(request.endsAt)}</p>
                  </div>
                  <span className="production-panel-total">{request.status}</span>
                </div>
                <p>{request.reason}</p>
                {request.status === "PENDING" ? (
                  <form className="production-hr-review" onSubmit={(event) => reviewLeave(event, request)}>
                    <label><span>Review notes (required for rejection)</span><input name="reviewNotes" maxLength={1000} /></label>
                    <button className="production-primary-button" disabled={isSaving} name="decision" value="APPROVED" type="submit">Approve</button>
                    <button className="production-table-action" disabled={isSaving} name="decision" value="REJECTED" type="submit">Reject</button>
                  </form>
                ) : request.reviewNotes && <p className="production-reel-explainer">Review: {request.reviewNotes}</p>}
              </article>
            ))}
          </div>
        ) : <p className="production-chart-empty">No leave requests recorded.</p>}
      </section>

      <section className="production-panel production-hr-section" id="hr-training">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">HSE &amp; COMPETENCY</span>
            <h2>Safety training</h2>
          </div>
          <span className="production-panel-total">{expiringTrainingCount} expired / due</span>
        </div>
        <form className="production-reel-form production-hr-form" onSubmit={addTraining}>
          <label>
            <span>Employee</span>
            <select name="employeeId" required defaultValue="">
              <option value="" disabled>Select employee</option>
              {orgEmployees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeNo} · {employee.name}</option>)}
            </select>
          </label>
          <label><span>Training</span><input name="trainingName" required maxLength={160} /></label>
          <label><span>Provider</span><input name="provider" maxLength={120} /></label>
          <label><span>Completed</span><input name="completedAt" type="date" required /></label>
          <label><span>Expires (optional)</span><input name="expiresAt" type="date" /></label>
          <label className="production-hr-wide"><span>Notes</span><input name="notes" maxLength={1000} /></label>
          <button className="production-primary-button" disabled={!orgEmployees.length || isSaving} type="submit">Save training record</button>
        </form>
        {orgTrainings.length ? (
          <div className="production-table-scroll">
            <table className="production-data-table">
              <thead><tr><th>Employee</th><th>Training</th><th>Provider</th><th>Completed</th><th>Expiry</th><th>State</th></tr></thead>
              <tbody>{orgTrainings.map((training) => {
                const expiryDate = training.expiresAt?.slice(0, 10) ?? "";
                const trainingState = !expiryDate
                  ? "NO EXPIRY"
                  : expiryDate < todayKey
                    ? "EXPIRED"
                    : expiryDate <= trainingDueCutoffKey
                      ? "DUE SOON"
                      : "CURRENT";
                return (
                  <tr key={training.id}>
                    <td><strong>{training.employee.employeeNo}</strong><small>{training.employee.name}</small></td>
                    <td>{training.trainingName}</td>
                    <td>{training.provider || "—"}</td>
                    <td>{dateOnlyLabel(training.completedAt)}</td>
                    <td>{training.expiresAt ? dateOnlyLabel(training.expiresAt) : "No expiry"}</td>
                    <td><span className={`production-hr-training-state is-${trainingState.toLowerCase().replace(" ", "-")}`}>{trainingState}</span></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <p className="production-chart-empty">No safety training records yet.</p>}
      </section>

      <section className="production-panel production-hr-section" id="hr-incidents">
        <div className="production-panel-heading">
          <div>
            <span className="production-panel-kicker">INCIDENTS &amp; NEAR MISSES</span>
            <h2>Safety incident register</h2>
          </div>
          <span className="production-panel-total">{openIncidentCount} open · {orgIncidents.length} total</span>
        </div>
        <p className="production-reel-explainer">
          Record incidents, hazards, and near misses. Track investigations and corrective actions through closure.
        </p>
        <form className="production-reel-form production-hr-form" onSubmit={reportSafetyIncident}>
          <label>
            <span>Incident type</span>
            <select name="incidentType" defaultValue="NEAR_MISS" required>
              {PRODUCTION_SAFETY_INCIDENT_TYPES.map((type) => (
                <option key={type} value={type}>{type.replaceAll("_", " ")}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Severity</span>
            <select name="severity" defaultValue="LOW" required>
              {PRODUCTION_SAFETY_SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>{severity}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Employee (optional)</span>
            <select name="employeeId" defaultValue="">
              <option value="">Not employee-specific</option>
              {orgEmployees.map((employee) => (
                <option key={employee.id} value={employee.id}>{employee.employeeNo} · {employee.name}</option>
              ))}
            </select>
          </label>
          <label><span>Incident title</span><input name="title" required maxLength={160} /></label>
          <label><span>Occurred at</span><input name="occurredAt" type="datetime-local" defaultValue={localDateTimeValue()} required /></label>
          <label><span>Location</span><input name="location" maxLength={160} /></label>
          <label className="production-hr-wide"><span>Description</span><textarea name="description" rows={3} maxLength={2000} required /></label>
          <label className="production-hr-wide"><span>Immediate action taken</span><textarea name="immediateAction" rows={2} maxLength={1000} /></label>
          <button className="production-primary-button" disabled={!workspaceId || isSaving} type="submit">Report incident</button>
        </form>

        {orgIncidents.length ? (
          <div className="production-hr-shifts">
            {orgIncidents
              .slice()
              .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))
              .map((incident) => (
                <article className="production-hr-shift production-hr-incident" key={incident.id}>
                  <div className="production-panel-heading">
                    <div>
                      <h3>{incident.title}</h3>
                      <p>
                        {incident.incidentType.replaceAll("_", " ")} · {new Date(incident.occurredAt).toLocaleString()}
                        {incident.employee && ` · ${incident.employee.employeeNo} ${incident.employee.name}`}
                        {incident.location && ` · ${incident.location}`}
                      </p>
                    </div>
                    <div className="production-hr-incident-badges">
                      <span className={`production-quality-severity severity-${incident.severity.toLowerCase()}`}>{incident.severity}</span>
                      <span className="production-panel-total">{incident.status}</span>
                    </div>
                  </div>
                  <p>{incident.description}</p>
                  {incident.immediateAction && (
                    <p className="production-hr-incident-detail"><strong>Immediate action:</strong> {incident.immediateAction}</p>
                  )}
                  {incident.status === "CLOSED" ? (
                    <div className="production-hr-incident-closure">
                      <p><strong>Investigation:</strong> {incident.investigationNotes}</p>
                      <p><strong>Corrective action:</strong> {incident.correctiveAction}</p>
                      <small>
                        Closed {incident.closedAt ? new Date(incident.closedAt).toLocaleString() : ""}
                        {incident.closedBy?.name ? ` by ${incident.closedBy.name}` : ""}
                      </small>
                    </div>
                  ) : (
                    <form
                      className="production-hr-incident-review"
                      onSubmit={(event) => void updateSafetyIncident(event, incident)}
                    >
                      <label>
                        <span>Investigation findings (required to close)</span>
                        <textarea name="investigationNotes" defaultValue={incident.investigationNotes} rows={2} maxLength={2000} required={incident.status === "INVESTIGATING"} />
                      </label>
                      <label>
                        <span>Corrective / preventive action (required to close)</span>
                        <textarea name="correctiveAction" defaultValue={incident.correctiveAction} rows={2} maxLength={2000} required={incident.status === "INVESTIGATING"} />
                      </label>
                      {incident.status === "OPEN" ? (
                        <button className="production-primary-button" disabled={isSaving} name="status" value="INVESTIGATING" type="submit">
                          Start investigation
                        </button>
                      ) : (
                        <>
                          <button className="production-table-action" disabled={isSaving} name="status" value="INVESTIGATING" type="submit">
                            Save investigation
                          </button>
                          <button className="production-primary-button" disabled={isSaving} name="status" value="CLOSED" type="submit">
                            Close incident
                          </button>
                        </>
                      )}
                    </form>
                  )}
                  <small className="production-hr-incident-reporter">
                    Reported by {incident.createdBy?.name || "Production user"}
                  </small>
                </article>
              ))}
          </div>
        ) : <p className="production-chart-empty">No safety incidents or near misses reported.</p>}
      </section>
    </div>
  );
}
