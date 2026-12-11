import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canMutateOperationalData, forbidden } from "@/lib/auth/rbac";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  return withSession(async (user) => {
    const { id } = await params;

    const report = await db.report.findFirst({
      where: { id, companyId: user.companyId },
      include: { createdBy: { select: { name: true } } },
    });
    if (!report) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

    return Response.json({
      id: report.id,
      title: report.title,
      type: report.type,
      periodStart: report.periodStart,
      periodEnd: report.periodEnd,
      scopes: report.scopes,
      createdAt: report.createdAt.toISOString(),
      createdByName: report.createdBy.name,
      content: safeParse(report.content),
    });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return withSession(async (user) => {
    if (!canMutateOperationalData(user.role)) return forbidden();
    const { id } = await params;

    const deleted = await db.report.deleteMany({ where: { id, companyId: user.companyId } });
    if (deleted.count === 0) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    return Response.json({ ok: true });
  });
}

function safeParse(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json || "{}");
  } catch {
    return {};
  }
}
