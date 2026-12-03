import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_PRODUCTION_JOB_SHEET_SERIES_PREFIX,
  formatProductionJobSheetNumber,
} from "@/lib/production-data";

export function createProductionJobSheetNumber(seriesPrefix: string): string {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const suffix = randomUUID().replaceAll("-", "").slice(0, 6);
  return formatProductionJobSheetNumber(seriesPrefix, date, suffix);
}

export async function getProductionJobSheetSeriesPrefix(
  companyId: string,
): Promise<string> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { jobSheetSeriesPrefix: true },
  });
  return company?.jobSheetSeriesPrefix ?? DEFAULT_PRODUCTION_JOB_SHEET_SERIES_PREFIX;
}
