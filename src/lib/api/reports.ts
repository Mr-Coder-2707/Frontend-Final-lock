import { ApiError, get, getBlob, post } from "./client";
import type { ReportFull, ReportSummary, ReportConfigRequest } from "./types";
import { isShowcaseMode, showcaseReports } from "@/lib/showcase";

export const reportsApi = {
  create: async (_body: ReportConfigRequest) => {
    const assessments = await get<Array<{ id: string; period_start: string; period_end: string }>>("/api/assessments");
    if (!assessments.length) throw new ApiError(404, "NO_ASSESSMENT", "Create an assessment before generating a report.");
    const assessment = assessments[0];
    const draft = await post<{ id: string; version: number; status: "draft" }>(
      `/api/assessments/${encodeURIComponent(assessment.id)}/draft-report`,
      {},
    );
    return {
      id: draft.id,
      title: `CARBONA assessment report`,
      type: "footprint",
      periodStart: assessment.period_start,
      periodEnd: assessment.period_end,
      scopes: "1,2,3",
      createdAt: new Date().toISOString(),
      createdByName: "",
      content: {
        kpis: { totalCo2: 0, scope1: 0, scope2: 0, scope3: 0, energy: 0, output: 0, intensity: 0 },
        monthly: [],
        includeCharts: true,
        includeRecommendations: true,
        includeInsights: true,
      },
    } satisfies ReportFull;
  },
  list: async () => (isShowcaseMode() ? showcaseReports : [] as ReportSummary[]),
  get: async (_id: string): Promise<ReportFull> => {
    throw new ApiError(501, "NOT_IMPLEMENTED", "The backend does not expose report preview metadata.");
  },
  remove: async (_id: string): Promise<void> => {
    throw new ApiError(501, "NOT_IMPLEMENTED", "The backend does not expose report deletion.");
  },
  download: (id: string) => getBlob(`/api/reports/${encodeURIComponent(id)}/download`),
};
