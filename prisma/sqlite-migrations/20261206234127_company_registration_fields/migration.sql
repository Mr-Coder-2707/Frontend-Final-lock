ALTER TABLE "Company" ADD COLUMN "employeeCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Company" ADD COLUMN "facilityNumbers" TEXT NOT NULL DEFAULT '[]';
CREATE UNIQUE INDEX "Company_taxRegistration_key" ON "Company"("taxRegistration");
