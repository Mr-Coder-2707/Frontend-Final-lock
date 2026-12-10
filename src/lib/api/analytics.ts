import { get } from "./client";
import type { DashboardData, ProductionData } from "./types";
import { getShowcaseDashboard, getShowcaseProduction, isShowcaseMode } from "@/lib/showcase";

export type DashboardPeriod = "all" | "y2025" | "y2024" | "last6" | "last3";

export const analyticsApi = {
  dashboard: async (_period: DashboardPeriod = "all", granularity: "monthly" | "quarterly" = "monthly"): Promise<DashboardData> => {
    if (isShowcaseMode()) return getShowcaseDashboard(_period, granularity);
    const assessments = await get<Array<{
      id: string;
      period_start: string;
      period_end: string;
      status: string;
    }>>("/api/assessments");
    const latest = assessments[0];
    if (!latest) {
      return {
        kpis: { totalCo2: 0, scope1: 0, scope2: 0, scope3: 0, reductionPct: 0, reductionAbs: 0, energy: 0, energyDeltaPct: 0, output: 0, outputDeltaPct: 0, intensity: 0 },
        trend: { granularity, points: [] },
        sources: [],
        energy: [],
        insights: [],
        recommendations: [],
        activity: [],
        months: { first: "", last: "", count: 0 },
      } satisfies DashboardData;
    }
    const results = await get<import("./types").AssessmentResults>(
      `/api/assessments/${encodeURIComponent(latest.id)}/results`,
    );
    const totalCo2 = results.total_kgco2e / 1000;
    return {
      kpis: { totalCo2, scope1: totalCo2, scope2: 0, scope3: 0, reductionPct: 0, reductionAbs: 0, energy: 0, energyDeltaPct: 0, output: 0, outputDeltaPct: 0, intensity: 0 },
      trend: { granularity, points: [{ label: latest.period_end, scope1: totalCo2, scope2: 0, scope3: 0 }] },
      sources: results.details.map((detail) => ({ key: detail.activity_type, value: detail.kgco2e / 1000, pct: results.total_kgco2e ? (detail.kgco2e / results.total_kgco2e) * 100 : 0 })),
      energy: [],
      insights: [],
      recommendations: [],
      activity: [],
      months: { first: latest.period_start, last: latest.period_end, count: 1 },
    } satisfies DashboardData;
  },
  production: (days: 7 | 30 | 90 = 30, lineId?: string) =>
    isShowcaseMode()
      ? Promise.resolve(getShowcaseProduction(days, lineId))
      : get<ProductionData>(`/analytics/production?days=${days}${lineId ? `&lineId=${lineId}` : ""}`),
};
