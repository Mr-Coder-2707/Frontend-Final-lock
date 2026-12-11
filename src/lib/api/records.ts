import { apiUrl, get, post } from "./client";
import type { MonthlyRecord, UploadFile, ValidationCheck, ValidationFinding } from "./types";

export const recordsApi = {
  list: () => get<MonthlyRecord[]>("/api/records"),
  import: (filename: string, rows: Record<string, unknown>[]) =>
    post<{ upload: UploadFile; rowsAdded: number; findings: ValidationFinding[] }>(
      "/api/records/import",
      { filename, rows },
      undefined,
      120_000,
    ),
  uploads: () => get<UploadFile[]>("/api/records/uploads"),
  validation: () => get<{ checks: ValidationCheck[]; findings: { upload: string; items: ValidationFinding[] }[] }>(
    "/api/records/validation",
  ),
  exportUrl: () => apiUrl("/api/records/export"),
  templateContent: () => buildTemplateCsv(),
};

export function buildTemplateCsv(): string {
  const header = "month,fuel,process,electricity,transport,rawMaterials,waste,energy,output";
  const examples = [
    "2025-01,1520,1890,1420,308,188,95,9350,7150",
    "2025-02,1495,1875,1388,305,186,94,9212,7033",
    "2025-03,1512,1902,1401,311,189,96,9408,7241",
  ];
  return [header, ...examples].join("\n");
}
