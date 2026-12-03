CREATE TABLE "ProductionDeliveryRoute" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionDeliveryRoute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductionDeliveryRoute_workspaceId_name_destination_key"
ON "ProductionDeliveryRoute"("workspaceId", "name", "destination");

CREATE INDEX "ProductionDeliveryRoute_workspaceId_name_idx"
ON "ProductionDeliveryRoute"("workspaceId", "name");

CREATE TABLE "ProductionDeliveryDriver" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "licenseNumber" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionDeliveryDriver_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductionDeliveryDriver_workspaceId_licenseNumber_key"
ON "ProductionDeliveryDriver"("workspaceId", "licenseNumber");

CREATE INDEX "ProductionDeliveryDriver_workspaceId_name_idx"
ON "ProductionDeliveryDriver"("workspaceId", "name");

CREATE TABLE "ProductionDeliveryVehicle" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "registration" TEXT NOT NULL,
    "makeModel" TEXT NOT NULL,
    "capacity" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionDeliveryVehicle_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductionDeliveryVehicle_workspaceId_registration_key"
ON "ProductionDeliveryVehicle"("workspaceId", "registration");

CREATE INDEX "ProductionDeliveryVehicle_workspaceId_registration_idx"
ON "ProductionDeliveryVehicle"("workspaceId", "registration");
