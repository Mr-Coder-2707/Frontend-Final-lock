import { del, get, getBlob, patch, post, postForm } from "./client";
import type {
  ActivityRecord,
  Assessment,
  AssessmentRecommendations,
  AssessmentResults,
  ChatResponse,
  CompanyDocument,
  EmissionsFactor,
  FactorCoverage,
  HealthResponse,
  Membership,
} from "./types";

export const carbonaApi = {
  health: () => get<HealthResponse>("/api/health"),

  memberships: {
    list: () => get<Membership[]>("/api/admin/memberships"),
    upsert: (body: Membership) => post<Membership>("/api/admin/memberships", body),
    revoke: (userId: string, companyId: string) =>
      del<void>(`/api/admin/memberships/${encodeURIComponent(userId)}/${encodeURIComponent(companyId)}`),
  },

  factors: {
    list: (params: { activity_type?: string; geography?: string; year?: number; limit?: number; offset?: number } = {}) => {
      const search = new URLSearchParams();
      if (params.activity_type) search.set("activity_type", params.activity_type);
      if (params.geography) search.set("geography", params.geography);
      if (params.year) search.set("year", String(params.year));
      search.set("limit", String(params.limit ?? 100));
      search.set("offset", String(params.offset ?? 0));
      return get<EmissionsFactor[]>(`/api/factors?${search}`);
    },
    coverage: () => get<FactorCoverage>("/api/factors/coverage"),
  },

  adminFactors: {
    create: (body: Record<string, unknown>) =>
      post<{ id: string; approved: false }>("/api/admin/factors", body),
    approve: (id: string) => post<{ id: string; approved: true }>(`/api/admin/factors/${encodeURIComponent(id)}/approve`),
    revoke: (id: string) => del<void>(`/api/admin/factors/${encodeURIComponent(id)}`),
  },

  chat: (body: { question: string; conversation_id?: string; source_mode?: "company" | "regulatory" | "mixed" }) =>
    post<ChatResponse>("/api/chat", body, undefined, 120_000),
  conversations: () =>
    get<{ id: string; title: string; created_at: string }[]>("/api/chat/conversations"),
  agent: (body: { question: string; assessment_id?: string; source_mode?: "company" | "regulatory" | "mixed" }) =>
    post<import("./types").AgentResponse>("/api/agent/run", body, undefined, 120_000),

  files: {
    upload: (file: File, assessmentId?: string) => {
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
    list: () => get<CompanyDocument[]>("/api/files"),
  },

  regulations: {
    upload: (file: File) => {
      const form = new FormData();
      form.set("file", file);
      return postForm<{ id: string; status: "indexed"; synthetic_or_team_supplied: true }>(
        "/api/admin/regulations",
        form,
        undefined,
        120_000,
      );
    },
  },

  assessments: {
    create: (periodStart: string, periodEnd: string) =>
      post<Assessment>("/api/assessments", { period_start: periodStart, period_end: periodEnd }),
    list: () => get<Assessment[]>("/api/assessments"),
    get: (id: string) => get<Assessment>(`/api/assessments/${encodeURIComponent(id)}`),
    records: (assessmentId: string) =>
      get<ActivityRecord[]>(`/api/assessments/${encodeURIComponent(assessmentId)}/records`),
    patchRecord: (
      assessmentId: string,
      recordId: string,
      body: Partial<Pick<ActivityRecord, "quantity" | "activity_type" | "unit" | "fuel" | "period" | "status" | "notes">>,
    ) =>
      patch<{ id: string; updated: boolean }>(
        `/api/assessments/${encodeURIComponent(assessmentId)}/records/${encodeURIComponent(recordId)}`,
        body,
      ),
    review: (id: string) =>
      post<{ id: string; status: string }>(`/api/assessments/${encodeURIComponent(id)}/review`, {}),
    results: (id: string) =>
      get<AssessmentResults>(`/api/assessments/${encodeURIComponent(id)}/results`),
    recommendations: (id: string) =>
      get<AssessmentRecommendations>(`/api/assessments/${encodeURIComponent(id)}/recommendations`),
    approveResults: (id: string) =>
      post<{ id: string; status: string }>(`/api/assessments/${encodeURIComponent(id)}/approve-results`, {}),
    approveReport: (id: string) =>
      post<{ id: string; version: number; status: "approved" }>(
        `/api/assessments/${encodeURIComponent(id)}/approve-report`,
        {},
      ),
    draftReport: (id: string) =>
      post<{ id: string; version: number; status: "draft" }>(
        `/api/assessments/${encodeURIComponent(id)}/draft-report`,
        {},
      ),
  },

  reports: {
    download: (reportId: string) => getBlob(`/api/reports/${encodeURIComponent(reportId)}/download`),
  },
};
