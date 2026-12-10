import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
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
}

export async function DELETE(_req: Request, { params }: Params) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await params;

  await db.report.deleteMany({ where: { id, companyId: user.companyId } });
  return Response.json({ ok: true });
}

function safeParse(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json || "{}");
  } catch {
    return {};
  }
}
