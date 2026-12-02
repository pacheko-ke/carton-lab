CREATE TABLE "ProductionOperationPause" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL DEFAULT 'global-production',
    "scheduleId" TEXT NOT NULL,
    "machineId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductionOperationPause_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "ProductionMaintenanceTicket"
ADD COLUMN "operationPauseId" TEXT;

CREATE UNIQUE INDEX "ProductionMaintenanceTicket_operationPauseId_key"
ON "ProductionMaintenanceTicket"("operationPauseId");

CREATE INDEX "ProductionOperationPause_workspaceId_startedAt_idx"
ON "ProductionOperationPause"("workspaceId", "startedAt");

CREATE INDEX "ProductionOperationPause_scheduleId_endedAt_idx"
ON "ProductionOperationPause"("scheduleId", "endedAt");

CREATE INDEX "ProductionOperationPause_machineId_startedAt_idx"
ON "ProductionOperationPause"("machineId", "startedAt");

ALTER TABLE "ProductionOperationPause"
ADD CONSTRAINT "ProductionOperationPause_scheduleId_fkey"
FOREIGN KEY ("scheduleId") REFERENCES "ProductionOperationSchedule"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProductionOperationPause"
ADD CONSTRAINT "ProductionOperationPause_machineId_fkey"
FOREIGN KEY ("machineId") REFERENCES "ProductionMachine"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProductionMaintenanceTicket"
ADD CONSTRAINT "ProductionMaintenanceTicket_operationPauseId_fkey"
FOREIGN KEY ("operationPauseId") REFERENCES "ProductionOperationPause"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
