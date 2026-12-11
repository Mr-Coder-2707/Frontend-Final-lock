import { get } from "./client";
import type { DashboardData, ProductionData } from "./types";
import { getShowcaseDashboard, getShowcaseProduction, isShowcaseMode } from "@/lib/showcase";

export type DashboardPeriod = "all" | "y2025" | "y2024" | "last6" | "last3";

export const analyticsApi = {
  dashboard: async (period: DashboardPeriod = "all", granularity: "monthly" | "quarterly" = "monthly"): Promise<DashboardData> => {
    if (isShowcaseMode()) return getShowcaseDashboard(period, granularity);
    return get<DashboardData>(
      `/api/analytics/dashboard?period=${encodeURIComponent(period)}&granularity=${encodeURIComponent(granularity)}`,
    );
  },
  production: (days: 7 | 30 | 90 = 30, lineId?: string) =>
    isShowcaseMode()
      ? Promise.resolve(getShowcaseProduction(days, lineId))
      : get<ProductionData>(`/api/analytics/production?days=${days}${lineId ? `&lineId=${encodeURIComponent(lineId)}` : ""}`),
};
