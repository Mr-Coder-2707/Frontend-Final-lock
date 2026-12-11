import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { updateEmployeeStatus } from "@/lib/server/employee-status";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  return withSession(async (user) => {
    const { id } = await params;
    const parsed = z.object({ status: z.enum(["ACTIVE", "PENDING", "INACTIVE"]) }).safeParse(
      await req.json().catch(() => null),
    );
    if (!parsed.success) return Response.json({ error: "INVALID_STATUS" }, { status: 400 });

    const result = await updateEmployeeStatus(user, id, parsed.data.status, {
      findEmployee: (employeeId, companyId) =>
        db.user.findFirst({
          where: { id: employeeId, companyId },
          select: { id: true, companyId: true, role: true, status: true },
        }),
      updateActiveStatus: async (employeeId, companyId, nextStatus) => {
        const res = await db.user.updateMany({
          where: { id: employeeId, companyId, status: { not: "INACTIVE" } },
          data: { status: nextStatus },
        });
        return res.count;
      },
      getSerializedEmployee: async (employeeId, companyId) => {
        const employee = await db.user.findFirst({
          where: { id: employeeId, companyId },
        });
        if (!employee) return null;
        return {
          id: employee.id,
          name: employee.name,
          email: employee.email,
          role: employee.role,
          department: employee.department,
          status: employee.status,
          joinedAt: employee.createdAt.toISOString(),
        };
      },
    });

    return Response.json(result.body, { status: result.status });
  });
}
