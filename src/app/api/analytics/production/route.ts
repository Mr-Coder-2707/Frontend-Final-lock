import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import {
  computeProductionKpis,
  computeLineSummaries,
  computeDailyTotals,
  EFFICIENCY_TARGET,
  type LineReadingRow,
  type LineInfo,
} from "@/lib/emissions";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const url = new URL(req.url);
  const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 30));
  const lineId = url.searchParams.get("lineId") || undefined;

  const lines = await db.productionLine.findMany({
    where: { companyId: user.companyId },
    orderBy: { sortOrder: "asc" },
  });

  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  const sinceIso = since.toISOString().slice(0, 10);

  const readings = await db.lineReading.findMany({
    where: {
      line: { companyId: user.companyId },
      date: { gte: sinceIso },
      ...(lineId ? { lineId } : {}),
    },
    orderBy: { date: "asc" },
  });

  const rows: LineReadingRow[] = readings.map((r) => ({
    lineId: r.lineId,
    date: r.date,
    energy: r.energy,
    co2: r.co2,
    output: r.output,
  }));

  const lineInfos: LineInfo[] = lines.map((l) => ({ id: l.id, name: l.name, sortOrder: l.sortOrder }));
  const summaries = computeLineSummaries(lineInfos, rows);

  const alerts = summaries
    .filter((l) => l.status !== "RUNNING")
    .map((l) => ({
      id: l.id,
      titleKey: l.status === "MAINTENANCE" ? "alerts.maintenance" : "alerts.efficiencyBelow",
      params: { line: l.name },
      severity: l.status === "MAINTENANCE" ? ("info" as const) : ("warning" as const),
    }));

  return Response.json({
    kpis: computeProductionKpis(rows),
    daily: computeDailyTotals(rows),
    lines: summaries,
    alerts,
    target: EFFICIENCY_TARGET,
  });
}
