import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canMutateOperationalData, forbidden } from "@/lib/auth/rbac";
import {
  computeKpis,
  computeTrend,
  computeInsights,
  computeRecommendations,
  type MonthlyRecordRow,
  type SourceSlice,
} from "@/lib/emissions";

export async function GET() {
  return withSession(async (user) => {
    const reports = await db.report.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: "desc" },
      include: { createdBy: { select: { name: true } } },
    });
    return Response.json(
      reports.map((r) => ({
        id: r.id,
        title: r.title,
        type: r.type,
        periodStart: r.periodStart,
        periodEnd: r.periodEnd,
        scopes: r.scopes,
        createdAt: r.createdAt.toISOString(),
        createdByName: r.createdBy.name,
      })),
    );
  });
}

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canMutateOperationalData(user.role)) return forbidden();
    const body = (await req.json().catch(() => null)) as {
      type?: string;
      periodStart?: string;
      periodEnd?: string;
      scopes?: string;
      includeCharts?: boolean;
      includeRecommendations?: boolean;
      includeInsights?: boolean;
    } | null;

    const type = body?.type || "footprint";
    const periodStart = body?.periodStart;
    const periodEnd = body?.periodEnd;
    const scopes = body?.scopes || "1,2,3";
    if (!periodStart || !periodEnd) {
      return Response.json({ error: "MISSING_FIELDS" }, { status: 400 });
    }

    const records = await db.monthlyRecord.findMany({
      where: { companyId: user.companyId, month: { gte: periodStart, lte: periodEnd } },
      orderBy: { month: "asc" },
    });
    const rows: MonthlyRecordRow[] = records.map((r) => ({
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

    const scopeNums = scopes.split(",").map((s) => Number(s.trim()));
    const filtered = rows.map((r) => ({
      ...r,
      fuel: scopeNums.includes(1) ? r.fuel : 0,
      process: scopeNums.includes(1) ? r.process : 0,
      electricity: scopeNums.includes(2) ? r.electricity : 0,
      transport: scopeNums.includes(3) ? r.transport : 0,
      rawMaterials: scopeNums.includes(3) ? r.rawMaterials : 0,
      waste: scopeNums.includes(3) ? r.waste : 0,
    }));

    const kpis = computeKpis(filtered);
    const sources = computeSourcesFor(filtered);
    const recommendations = body?.includeRecommendations ? computeRecommendations(filtered, kpis) : [];
    const insights = body?.includeInsights ? computeInsights(filtered, kpis, sources) : [];

    const typeTitles: Record<string, string> = {
      footprint: "Carbon Footprint Report",
      energy: "Energy Consumption Report",
      sustainability: "Sustainability Summary",
      compliance: "Regulatory Compliance Summary (Egypt)",
    };

    const content = {
      kpis: {
        totalCo2: kpis.totalCo2,
        scope1: kpis.scope1,
        scope2: kpis.scope2,
        scope3: kpis.scope3,
        energy: kpis.energy,
        output: kpis.output,
        intensity: kpis.intensity,
      },
      monthly: computeTrend(filtered, "monthly"),
      recommendations,
      insights,
      includeCharts: body?.includeCharts ?? true,
      includeRecommendations: body?.includeRecommendations ?? true,
      includeInsights: body?.includeInsights ?? true,
    };

    const created = await db.report.create({
      data: {
        companyId: user.companyId,
        createdById: user.id,
        type,
        periodStart,
        periodEnd,
        scopes,
        title: `${typeTitles[type] || "Report"} – ${periodStart.replace("-", "/")}–${periodEnd.replace("-", "/")}`,
        content: JSON.stringify(content),
      },
    });

    await db.activityLog.create({
      data: {
        companyId: user.companyId,
        activity: "Report generated",
        details: `${typeTitles[type] || "Report"} – ${periodStart.replace("-", "/")}–${periodEnd.replace("-", "/")}`,
        status: "Completed",
      },
    });

    return Response.json({
      id: created.id,
      title: created.title,
      type,
      periodStart,
      periodEnd,
      scopes,
      createdAt: created.createdAt.toISOString(),
      createdByName: user.name,
      content,
    });
  });
}

function computeSourcesFor(rows: MonthlyRecordRow[]): SourceSlice[] {
  const totals = { fuel: 0, process: 0, electricity: 0, transport: 0, rawMaterials: 0, waste: 0 };
  for (const r of rows) {
    totals.fuel += r.fuel;
    totals.process += r.process;
    totals.electricity += r.electricity;
    totals.transport += r.transport;
    totals.rawMaterials += r.rawMaterials;
    totals.waste += r.waste;
  }
  const grand = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  return [
    { key: "fuel", value: Math.round(totals.fuel), pct: Math.round((totals.fuel / grand) * 1000) / 10 },
    { key: "process", value: Math.round(totals.process), pct: Math.round((totals.process / grand) * 1000) / 10 },
    { key: "electricity", value: Math.round(totals.electricity), pct: Math.round((totals.electricity / grand) * 1000) / 10 },
    { key: "transport", value: Math.round(totals.transport), pct: Math.round((totals.transport / grand) * 1000) / 10 },
    { key: "rawMaterials", value: Math.round(totals.rawMaterials), pct: Math.round((totals.rawMaterials / grand) * 1000) / 10 },
    { key: "waste", value: Math.round(totals.waste), pct: Math.round((totals.waste / grand) * 1000) / 10 },
  ] as SourceSlice[];
}
