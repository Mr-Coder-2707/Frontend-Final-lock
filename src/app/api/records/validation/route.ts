import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { validateMonthlyRecords, type MonthlyRecordRow } from "@/lib/emissions";

export async function GET() {
  return withSession(async (user) => {
    const records = await db.monthlyRecord.findMany({
      where: { companyId: user.companyId },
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

    const uploads = await db.uploadFile.findMany({
      where: { companyId: user.companyId, status: "processed" },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { user: { select: { name: true } } },
    });

    return Response.json({
      checks: validateMonthlyRecords(rows),
      findings: uploads.map((u) => ({
        upload: `${u.filename} · ${u.user.name}`,
        items: safeParse(u.findings),
      })),
    });
  });
}

function safeParse(json: string): { row: number; field: string; message: string }[] {
  try {
    return JSON.parse(json || "[]");
  } catch {
    return [];
  }
}
