function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && Boolean(value.trim()) && value.length <= maximum;
}

function isBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.length <= maximum;
}

function isPositiveIntegerString(
  value: unknown,
  maximum = 100_000_000,
): value is string {
  return typeof value === "string" &&
    /^[1-9]\d*$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) <= maximum;
}

export type ProductionWarehousePalletInput = {
  jobId: string;
  quantity: string;
  unitsPerBundle: string;
  bundlesPerPallet: string;
  location: string;
  notes: string;
};

export type WarehousePalletAllocation = {
  quantity: number;
  bundleCount: number;
};

export const MAX_WAREHOUSE_PALLETS_PER_RECEIPT = 500;
export const MAX_WAREHOUSE_PACKING_SIZE = 100_000;
export const DEFAULT_WAREHOUSE_UNITS_PER_BUNDLE = 20;
export const DEFAULT_WAREHOUSE_BUNDLES_PER_PALLET = 30;

export function splitWarehouseReceiptIntoPallets(
  quantity: number,
  unitsPerBundle: number,
  bundlesPerPallet: number,
): WarehousePalletAllocation[] | null {
  if (
    !Number.isSafeInteger(quantity) ||
    !Number.isSafeInteger(unitsPerBundle) ||
    !Number.isSafeInteger(bundlesPerPallet) ||
    quantity < 1 ||
    unitsPerBundle < 1 ||
    bundlesPerPallet < 1
  ) {
    return null;
  }
  const palletCapacity = unitsPerBundle * bundlesPerPallet;
  if (!Number.isSafeInteger(palletCapacity)) return null;

  const palletCount = Math.ceil(quantity / palletCapacity);
  if (palletCount > MAX_WAREHOUSE_PALLETS_PER_RECEIPT) return null;

  return Array.from({ length: palletCount }, (_, index) => {
    const palletQuantity = Math.min(
      palletCapacity,
      quantity - index * palletCapacity,
    );
    return {
      quantity: palletQuantity,
      bundleCount: Math.ceil(palletQuantity / unitsPerBundle),
    };
  });
}

export function receivableFinishedGoodsQuantity(
  orderQuantity: number,
  packedQuantity: number,
  receivedQuantity: number,
): number {
  if (
    !Number.isSafeInteger(orderQuantity) ||
    !Number.isSafeInteger(packedQuantity) ||
    !Number.isSafeInteger(receivedQuantity) ||
    orderQuantity < 0 ||
    packedQuantity < 0 ||
    receivedQuantity < 0
  ) {
    return 0;
  }
  return Math.max(0, Math.min(orderQuantity, packedQuantity) - receivedQuantity);
}

export function validateProductionWarehousePallet(
  value: unknown,
): value is ProductionWarehousePalletInput {
  return isRecord(value) &&
    isNonEmptyString(value.jobId, 100) &&
    isPositiveIntegerString(value.quantity) &&
    isPositiveIntegerString(value.unitsPerBundle, MAX_WAREHOUSE_PACKING_SIZE) &&
    isPositiveIntegerString(value.bundlesPerPallet, MAX_WAREHOUSE_PACKING_SIZE) &&
    isNonEmptyString(value.location, 120) &&
    isBoundedString(value.notes, 500);
}

export type ProductionDispatchInput = {
  jobId: string;
  vehicleId: string;
  driverId: string;
  routeId: string;
  notes: string;
  lines: Array<{ palletId: string; quantity: string }>;
};

export function validateProductionDispatch(
  value: unknown,
): value is ProductionDispatchInput {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value.jobId, 100) ||
    !isNonEmptyString(value.vehicleId, 100) ||
    !isNonEmptyString(value.driverId, 100) ||
    !isBoundedString(value.routeId, 100) ||
    !isBoundedString(value.notes, 500) ||
    !Array.isArray(value.lines) ||
    value.lines.length < 1 ||
    value.lines.length > 50
  ) {
    return false;
  }
  const palletIds = new Set<string>();
  return value.lines.every((line) => {
    if (
      !isRecord(line) ||
      !isNonEmptyString(line.palletId, 100) ||
      !isPositiveIntegerString(line.quantity) ||
      palletIds.has(line.palletId)
    ) {
      return false;
    }
    palletIds.add(line.palletId);
    return true;
  });
}

export type ProductionDeliveryInput = {
  receivedBy: string;
  deliveryNotes: string;
};

export function validateProductionDelivery(
  value: unknown,
): value is ProductionDeliveryInput {
  return isRecord(value) &&
    isNonEmptyString(value.receivedBy, 120) &&
    isBoundedString(value.deliveryNotes, 500);
}
