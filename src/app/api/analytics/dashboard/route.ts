import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import {
  computeKpis,
  computeTrend,
  computeSources,
  computeEnergySplit,
  computeInsights,
  computeRecommendations,
  addMonthsStr,
  type MonthlyRecordRow,
} from "@/lib/emissions";

const PERIODS: Record<string, string> = {
  y2025: "2025-01",
  y2024: "2024-01",
};

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const url = new URL(req.url);
  const period = url.searchParams.get("period") || "all";
  const granularity = url.searchParams.get("granularity") === "quarterly" ? "quarterly" : "monthly";

  const records = await db.monthlyRecord.findMany({
    where: { companyId: user.companyId },
    orderBy: { month: "asc" },
  });

  let rows: MonthlyRecordRow[] = records.map((r) => ({
    month: r.month,
    fuel: r.fuel,
    process: r.process,
    electricity: r.electricity,
    transport: r.transport,
    rawMaterials: r.rawMaterials,
    waste: r.waste,
    energy: r.energy,
    output: r.output,
  }));

  // Period filtering — anchored to the dataset's last month so "last N months"
  // works for any dataset, not just the demo range.
  if (rows.length) {
    const lastMonth = rows[rows.length - 1].month;
    if (period === "y2025") {
      rows = rows.filter((r) => r.month.startsWith("2025"));
    } else if (period === "y2024") {
      rows = rows.filter((r) => r.month.startsWith("2024"));
    } else if (period === "last6") {
      const start = addMonthsStr(lastMonth, -5);
      rows = rows.filter((r) => r.month >= start);
    } else if (period === "last3") {
      const start = addMonthsStr(lastMonth, -2);
      rows = rows.filter((r) => r.month >= start);
    }
  }

  const kpis = computeKpis(rows);
  const sources = computeSources(rows);
  const data = {
    kpis,
    trend: { granularity, points: computeTrend(rows, granularity) },
    sources,
    energy: computeEnergySplit(rows),
    insights: computeInsights(rows, kpis, sources),
    recommendations: computeRecommendations(rows, kpis),
    activity: await db.activityLog.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    months: {
      first: rows[0]?.month ?? "",
      last: rows[rows.length - 1]?.month ?? "",
      count: rows.length,
    },
  };

  return Response.json(data);
}
