CREATE TABLE "Device" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "deviceId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "deviceType" TEXT NOT NULL DEFAULT 'ESP32 Smart Carbon Monitoring Box',
  "facility" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "config" TEXT NOT NULL DEFAULT '{}',
  "lastSeenAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Device_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "DeviceReading" (
  "id" TEXT NOT NULL,
  "deviceId" TEXT NOT NULL,
  "timestamp" TIMESTAMP(3) NOT NULL,
  "voltage" DOUBLE PRECISION,
  "current" DOUBLE PRECISION,
  "power" DOUBLE PRECISION,
  "energyKwh" DOUBLE PRECISION,
  "temperature" DOUBLE PRECISION,
  "humidity" DOUBLE PRECISION,
  "occupancy" BOOLEAN,
  "lightLevel" DOUBLE PRECISION,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DeviceReading_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Device_companyId_deviceId_key" ON "Device"("companyId", "deviceId");
CREATE INDEX "Device_companyId_lastSeenAt_idx" ON "Device"("companyId", "lastSeenAt");
CREATE UNIQUE INDEX "DeviceReading_deviceId_timestamp_key" ON "DeviceReading"("deviceId", "timestamp");
CREATE INDEX "DeviceReading_deviceId_timestamp_idx" ON "DeviceReading"("deviceId", "timestamp");
ALTER TABLE "Device" ADD CONSTRAINT "Device_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeviceReading" ADD CONSTRAINT "DeviceReading_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE public."Device" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."DeviceReading" ENABLE ROW LEVEL SECURITY;
