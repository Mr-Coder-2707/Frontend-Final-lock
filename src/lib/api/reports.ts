import { del, get, post } from "./client";
import type { ReportFull, ReportSummary, ReportConfigRequest } from "./types";
import { isShowcaseMode, showcaseReports } from "@/lib/showcase";

export const reportsApi = {
  create: (body: ReportConfigRequest) => post<ReportFull>("/api/reports", body),
  list: () => (isShowcaseMode() ? Promise.resolve(showcaseReports) : get<ReportSummary[]>("/api/reports")),
  get: (id: string) => get<ReportFull>(`/api/reports/${encodeURIComponent(id)}`),
  remove: (id: string) => del<{ ok: true }>(`/api/reports/${encodeURIComponent(id)}`),
};
