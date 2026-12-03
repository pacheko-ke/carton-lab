ALTER TABLE "ProductionWarehousePallet"
ADD COLUMN "unitsPerBundle" INTEGER,
ADD COLUMN "bundlesPerPallet" INTEGER,
ADD COLUMN "bundleCount" INTEGER;

ALTER TABLE "ProductionWarehousePallet"
ADD CONSTRAINT "ProductionWarehousePallet_bundle_packing_check"
CHECK (
  ("unitsPerBundle" IS NULL AND "bundlesPerPallet" IS NULL AND "bundleCount" IS NULL) OR
  (
    "unitsPerBundle" IS NOT NULL AND
    "bundlesPerPallet" IS NOT NULL AND
    "bundleCount" IS NOT NULL AND
    "unitsPerBundle" > 0 AND
    "bundlesPerPallet" > 0 AND
    "bundleCount" > 0
  )
);
