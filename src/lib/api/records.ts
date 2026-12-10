import { apiUrl, get, postForm } from "./client";
import type { MonthlyRecord, UploadFile, ValidationCheck } from "./types";

export const recordsApi = {
  list: () => get<MonthlyRecord[]>("/records"),
  import: (file: File, assessmentId?: string) => {
    const form = new FormData();
    form.set("file", file);
    form.set("kind", "company");
    if (assessmentId) form.set("assessment_id", assessmentId);
    return postForm<{ id: string; filename: string; extracted_records: number; status: "processed" }>(
      "/api/files",
      form,
      undefined,
      120_000,
    );
  },
  uploads: () => get<UploadFile[]>("/records/uploads"),
  validation: () => get<{ checks: ValidationCheck[]; findings: { upload: string; items: { row: number; field: string; message: string }[] }[] }>(
    "/records/validation",
  ),
  exportUrl: () => apiUrl("/records/export"),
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
