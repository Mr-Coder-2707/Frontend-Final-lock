import {
  computeDailyTotals,
  computeEnergySplit,
  computeInsights,
  computeKpis,
  computeLineSummaries,
  computeProductionKpis,
  computeRecommendations,
  computeSources,
  computeTrend,
  monthTotal,
  validateMonthlyRecords,
  type LineInfo,
  type LineReadingRow,
  type MonthlyRecordRow,
} from "./emissions.ts";
import type {
  DashboardData,
  MonthlyRecord,
  ProductionData,
  ReportSummary,
  UploadFile,
} from "./api/types.ts";

const SHOWCASE_SESSION_KEY = "carbona:showcase";
const ASSESSMENT_ID = "showcase-assessment-2025";
let showcaseInMemory = false;

export function isShowcaseMode(): boolean {
  if (typeof window === "undefined") return showcaseInMemory;
  try {
    return showcaseInMemory || window.sessionStorage.getItem(SHOWCASE_SESSION_KEY) === "1";
  } catch {
    return showcaseInMemory;
  }
}

export function setShowcaseMode(enabled: boolean): void {
  showcaseInMemory = enabled;
  if (typeof window === "undefined") return;
  try {
    if (enabled) window.sessionStorage.setItem(SHOWCASE_SESSION_KEY, "1");
    else window.sessionStorage.removeItem(SHOWCASE_SESSION_KEY);
  } catch {
    // The preview remains available for the current session when storage is disabled.
  }
}

export const showcaseRecords: MonthlyRecord[] = Array.from({ length: 24 }, (_, index) => {
  const date = new Date(Date.UTC(2024, index, 1));
  const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  const trend = 1 - index * 0.006;
  const seasonal = 1 + Math.sin((index / 12) * Math.PI * 2) * 0.025;
  const fuel = Math.round(1480 * trend * seasonal);
  const process = Math.round(1860 * trend * seasonal);
  const electricity = Math.round(1390 * trend * seasonal);
  const transport = Math.round(310 * trend);
  const rawMaterials = Math.round(185 * trend);
  const waste = Math.round(94 * trend);

  const record = {
    month,
    fuel,
    process,
    electricity,
    transport,
    rawMaterials,
    waste,
    energy: Math.round(9250 * trend * seasonal),
    output: Math.round(7100 * (1 + index * 0.002) * seasonal),
  };
  return { ...record, total: monthTotal(record) };
});

export function getShowcaseDashboard(
  period: "all" | "y2025" | "y2024" | "last6" | "last3",
  granularity: "monthly" | "quarterly",
): DashboardData {
  let rows = showcaseRecords as MonthlyRecordRow[];
  if (period === "y2024") rows = rows.filter((row) => row.month.startsWith("2024"));
  if (period === "y2025") rows = rows.filter((row) => row.month.startsWith("2025"));
  if (period === "last6") rows = rows.slice(-6);
  if (period === "last3") rows = rows.slice(-3);

  const kpis = computeKpis(rows);
  const sources = computeSources(rows);
  return {
    kpis,
    trend: { granularity, points: computeTrend(rows, granularity) },
    sources,
    energy: computeEnergySplit(rows),
    insights: computeInsights(rows, kpis, sources),
    recommendations: computeRecommendations(rows, kpis),
    activity: [
      { id: "showcase-activity-1", activity: "Data validation", details: "Monthly activity records reviewed", status: "Completed", createdAt: "2025-12-18T10:00:00.000Z" },
      { id: "showcase-activity-2", activity: "Emissions calculated", details: "2025 annual footprint refreshed", status: "Completed", createdAt: "2025-12-12T10:00:00.000Z" },
      { id: "showcase-activity-3", activity: "Efficiency alert", details: "Kiln line efficiency needs review", status: "Alert", createdAt: "2025-12-05T10:00:00.000Z" },
      { id: "showcase-activity-4", activity: "Report generated", details: "Annual footprint summary prepared", status: "Completed", createdAt: "2025-11-28T10:00:00.000Z" },
      { id: "showcase-activity-5", activity: "Data uploaded", details: "Monthly operations dataset added", status: "Completed", createdAt: "2025-11-20T10:00:00.000Z" },
      { id: "showcase-activity-6", activity: "Production data synced", details: "Production line readings reviewed", status: "Completed", createdAt: "2025-11-15T10:00:00.000Z" },
    ],
    months: { first: rows[0]?.month ?? "", last: rows.at(-1)?.month ?? "", count: rows.length },
  };
}

export function getShowcaseProduction(days: 7 | 30 | 90, lineId?: string): ProductionData {
  const lines: LineInfo[] = [
    { id: "line-1", name: "Line 1 · Kiln", sortOrder: 1 },
    { id: "line-2", name: "Line 2 · Mill", sortOrder: 2 },
    { id: "line-3", name: "Line 3 · Packing", sortOrder: 3 },
    { id: "line-4", name: "Line 4 · Kiln", sortOrder: 4 },
  ];
  const today = new Date();
  const readings: LineReadingRow[] = [];
  for (let day = days - 1; day >= 0; day--) {
    const date = new Date(today);
    date.setDate(today.getDate() - day);
    const dateKey = date.toISOString().slice(0, 10);
    for (const [index, line] of lines.entries()) {
      const factor = 1 + Math.sin((day + index * 3) / 8) * 0.06;
      const energy = Math.round((line.id === "line-1" ? 70 : line.id === "line-2" ? 45 : line.id === "line-3" ? 22 : 38) * factor);
      readings.push({
        lineId: line.id,
        date: dateKey,
        energy,
        co2: Math.round(energy * (0.34 + index * 0.045) * 10) / 10,
        output: line.id === "line-3" ? 0 : Math.round(energy * (line.id === "line-1" ? 0.82 : 0.55)),
      });
    }
  }
  const visibleReadings = lineId ? readings.filter((reading) => reading.lineId === lineId) : readings;
  const summaries = computeLineSummaries(lines, visibleReadings);
  return {
    kpis: computeProductionKpis(visibleReadings),
    daily: computeDailyTotals(visibleReadings),
    lines: summaries,
    alerts: summaries
      .filter((line) => line.status !== "RUNNING")
      .map((line) => ({
        id: line.id,
        titleKey: line.status === "MAINTENANCE" ? "alerts.maintenance" : "alerts.efficiencyBelow",
        params: { line: line.name },
        severity: line.status === "MAINTENANCE" ? "info" : "warning",
      })),
  };
}

export const showcaseUploads: UploadFile[] = [
  {
    id: "showcase-upload-1",
    filename: "annual-activity-summary.csv",
    fileType: "csv",
    sizeKb: 184,
    status: "processed",
    rowsAdded: 12,
    findings: [],
    createdAt: "2025-12-18T10:00:00.000Z",
    uploadedBy: "Operations team",
  },
  {
    id: "showcase-upload-2",
    filename: "energy-review-2025.pdf",
    fileType: "pdf",
    sizeKb: 924,
    status: "processed",
    rowsAdded: 0,
    findings: [],
    createdAt: "2025-12-05T10:00:00.000Z",
    uploadedBy: "Sustainability team",
  },
];

export const showcaseReports: ReportSummary[] = [
  {
    id: "showcase-report-1",
    title: "2025 Carbon Footprint Summary",
    type: "footprint",
    periodStart: "2025-01",
    periodEnd: "2025-12",
    scopes: "1,2,3",
    createdAt: "2025-12-18T10:00:00.000Z",
    createdByName: "Sustainability team",
  },
];

export function getShowcaseResponse(path: string): unknown | null {
  const route = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (route === "/records") return showcaseRecords;
  if (route === "/records/uploads") return showcaseUploads;
  if (route === "/records/validation") {
    return { checks: validateMonthlyRecords(showcaseRecords), findings: [] };
  }
  if (route === "/api/health") {
    return { status: "degraded", app: { status: "preview" }, retrieval: { status: "not-connected" } };
  }
  if (route === "/api/assessments") {
    return [{ id: ASSESSMENT_ID, period_start: "2025-01", period_end: "2025-12", status: "approved" }];
  }
  if (route === `/api/assessments/${ASSESSMENT_ID}/records`) return [];
  if (route === `/api/assessments/${ASSESSMENT_ID}/results`) {
    const rows = showcaseRecords.filter((row) => row.month.startsWith("2025"));
    const dashboard = getShowcaseDashboard("y2025", "monthly");
    return {
      assessment_id: ASSESSMENT_ID,
      total_kgco2e: dashboard.kpis.totalCo2 * 1000,
      details: [
        { record_id: "showcase-fuel", activity_type: "fuel", fuel: "Natural gas", unit: "tCO₂e", quantity: rows.reduce((sum, row) => sum + row.fuel, 0), kgco2e: dashboard.kpis.scope1 * 1000 },
        { record_id: "showcase-electricity", activity_type: "electricity", fuel: "Grid electricity", unit: "tCO₂e", quantity: rows.reduce((sum, row) => sum + row.electricity, 0), kgco2e: dashboard.kpis.scope2 * 1000 },
        { record_id: "showcase-transport", activity_type: "transport", fuel: "Freight", unit: "tCO₂e", quantity: rows.reduce((sum, row) => sum + row.transport, 0), kgco2e: dashboard.kpis.scope3 * 1000 },
      ],
      exclusions: [],
    };
  }
  if (route === "/api/admin/memberships") {
    return [
      { user_id: "amina.hassan@example.invalid", company_id: "showcase-company", role: "admin" },
      { user_id: "omar.saleh@example.invalid", company_id: "showcase-company", role: "employee" },
    ];
  }
  if (route === "/api/chat/conversations") return [];
  if (route === "/api/files") return showcaseUploads.map(({ id, filename, createdAt }) => ({
    id,
    filename,
    kind: "company",
    created_at: createdAt,
  }));
  if (route === "/api/factors") {
    return [
      { id: "sample-grid-eg", approved: true, activity_type: "electricity", fuel: "Egyptian grid", unit: "MWh", kgco2e_per_unit: 450, geography: "EG", source: "Illustrative reference" },
      { id: "sample-natural-gas", approved: true, activity_type: "fuel", fuel: "Natural gas", unit: "MWh", kgco2e_per_unit: 202, geography: "EG", source: "Illustrative reference" },
    ];
  }
  if (route === "/api/factors/coverage") {
    return { by_verification_status: { illustrative: 2 }, by_provisional: { true: 2 }, known_gaps: [] };
  }
  if (route === "/notifications") {
    return {
      notifications: [
        { id: "showcase-notification-1", title: "Monthly review ready", body: "Your sample activity dataset is ready to explore.", read: false, createdAt: "2025-12-18T10:00:00.000Z" },
        { id: "showcase-notification-2", title: "Efficiency insight", body: "Explore the production section for illustrative line trends.", read: true, createdAt: "2025-12-12T10:00:00.000Z" },
      ],
      unread: 1,
    };
  }
  if (route === "/subscriptions") {
    return {
      subscription: { planId: "free", status: "ACTIVE", interval: "monthly", startDate: "2025-01-01T00:00:00.000Z", renewalDate: null, canceledAt: null },
      history: [],
    };
  }
  return null;
}
