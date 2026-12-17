import { prisma } from "@/lib/prisma";

export const DEFAULT_COMPANY_TRIAL_TAX_PIN = "A000000000";

export const companyDetailsSelect = {
  id: true,
  name: true,
  country: true,
  contactEmail: true,
  contactPhone: true,
  address: true,
  timezone: true,
  currency: true,
  plateCostPerSquareInch: true,
  logoUrl: true,
  taxPin: true,
  employeeNumberNext: true,
  hrDepartments: true,
  hrJobTitles: true,
  hrWorkAreas: true,
  artworkVersionFormat: true,
  jobSheetSeriesPrefix: true,
  warehouseUnitsPerBundle: true,
  warehouseBundlesPerPallet: true,
  subscriptions: {
    select: {
      providerPlanId: true,
      status: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
    },
  },
} as const;

export async function getCompanyMembership(userId: string) {
  return prisma.companyMembership.findUnique({
    where: { userId },
    include: { company: { select: companyDetailsSelect } },
  });
}

export function canManageCompanyPlan(role: string) {
  return role === "OWNER";
}
