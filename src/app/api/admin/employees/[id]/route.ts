import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { removeSupabaseAuthUser } from "@/lib/server/supabase-auth";
import { safelyRemoveEmployee } from "@/lib/server/employee-deletion";
import { z } from "zod";
import type { Role } from "@/lib/api/types";
import { getAuthModeStatus } from "@/lib/auth/mode";

const VALID_ROLES: Role[] = ["COMPANY_ADMIN", "MANAGER", "ANALYST", "VIEWER"];
const updateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  role: z.enum(["COMPANY_ADMIN", "MANAGER", "ANALYST", "VIEWER"]).optional(),
  department: z.string().trim().max(100).optional(),
}).refine((value) => Object.values(value).some((entry) => entry !== undefined));
type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  return withSession(async (user) => {
    if (user.role !== "COMPANY_ADMIN" && user.role !== "MANAGER") {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const { id } = await params;
    const parsed = updateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
    const existing = await db.user.findFirst({ where: { id, companyId: user.companyId } });
    if (!existing) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    if (user.role !== "COMPANY_ADMIN" && (existing.role === "COMPANY_ADMIN" || parsed.data.role === "COMPANY_ADMIN")) {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }

    const data: Record<string, string> = {};
    if (parsed.data.name) data.name = parsed.data.name;
    if (parsed.data.department !== undefined) data.department = parsed.data.department;
    if (parsed.data.role && VALID_ROLES.includes(parsed.data.role)) data.role = parsed.data.role;

    const employee = await db.user.update({ where: { id: existing.id }, data });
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

/**
 * Permanently deactivates an employee account and removes their Supabase Auth
 * identity while preserving the User row and all historical records
 * (reports, uploads, conversations, and messages).
 */
export async function DELETE(_req: Request, { params }: Params) {
  return withSession(async (user) => {
    const authMode = getAuthModeStatus();
    if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
    const { id } = await params;
    const result = await safelyRemoveEmployee(user, id, {
      findEmployee: (employeeId, companyId) =>
        db.user.findFirst({
          where: { id: employeeId, companyId },
          select: { id: true, companyId: true, authUserId: true, status: true },
        }),
      isSupabaseAdminConfigured: () => authMode.mode === "local" ||
        Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SECRET_KEY?.trim()),
      removeSupabaseAuthUser: (authUserId) => authMode.mode === "local" ? Promise.resolve(true) : removeSupabaseAuthUser(authUserId),
      deactivateLocally: async (employeeId, companyId) => {
        const now = new Date();
        await db.$transaction([
          db.inviteCode.updateMany({
            where: { companyId, usedById: employeeId, revokedAt: null },
            data: { revokedAt: now },
          }),
          db.user.updateMany({
            where: { id: employeeId, companyId },
            data: { status: "INACTIVE", passwordHash: null },
          }),
        ]);
      },
      clearAuthUserId: async (employeeId, companyId) => {
        await db.user.updateMany({
          where: { id: employeeId, companyId },
          data: { authUserId: null },
        });
      },
    });
    return Response.json(result.body, { status: result.status });
  });
}
