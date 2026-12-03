ALTER TABLE "Company"
ADD COLUMN "artworkVersionFormat" TEXT NOT NULL DEFAULT 'V{number}',
ADD COLUMN "warehouseUnitsPerBundle" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN "warehouseBundlesPerPallet" INTEGER NOT NULL DEFAULT 30;

ALTER TABLE "Company"
ADD CONSTRAINT "Company_warehouse_packing_settings_check"
CHECK ("warehouseUnitsPerBundle" > 0 AND "warehouseBundlesPerPallet" > 0);
