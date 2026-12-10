import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  return withSession(async (user) => {
    if (user.role !== "COMPANY_ADMIN" && user.role !== "MANAGER") {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const { id } = await params;
    const parsed = z.object({ status: z.enum(["ACTIVE", "PENDING", "INACTIVE"]) }).safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) return Response.json({ error: "INVALID_STATUS" }, { status: 400 });
    const existing = await db.user.findFirst({ where: { id, companyId: user.companyId } });
    if (!existing) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    if (user.role !== "COMPANY_ADMIN" && existing.role === "COMPANY_ADMIN") {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    const employee = await db.user.update({ where: { id: existing.id }, data: { status: parsed.data.status } });
    return Response.json({
      employee: {
        id: employee.id,
        name: employee.name,
        email: employee.email,
        role: employee.role,
        department: employee.department,
        status: employee.status,
        joinedAt: employee.createdAt.toISOString(),
      },
    });
  });
}
