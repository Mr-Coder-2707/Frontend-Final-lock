import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/crypto";
import type { Role } from "@/lib/api/types";

const VALID_ROLES: Role[] = ["COMPANY_ADMIN", "MANAGER", "ANALYST", "VIEWER"];
const createEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  role: z.enum(["COMPANY_ADMIN", "MANAGER", "ANALYST", "VIEWER"]).optional(),
  department: z.string().trim().max(100).optional(),
});

export async function GET() {
  return withSession(async (user) => {
    if (user.role !== "COMPANY_ADMIN" && user.role !== "MANAGER") {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const employees = await db.user.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: "asc" },
    });
    const inviteCodes = await db.inviteCode.findMany({
      where: { companyId: user.companyId },
    });

    return Response.json({
      employees: employees.map((e) => ({
        id: e.id,
        name: e.name,
        email: e.email,
        role: e.role,
        department: e.department,
        status: e.status,
        joinedAt: e.createdAt.toISOString(),
      })),
      stats: {
        total: employees.length,
        pending: employees.filter((e) => e.status === "PENDING").length,
        active: employees.filter((e) => e.status === "ACTIVE").length,
      },
      inviteCodes: user.role === "COMPANY_ADMIN" ? inviteCodes.map((c) => ({
        id: c.id,
        code: c.code,
        used: Boolean(c.usedAt),
        createdAt: c.createdAt.toISOString(),
        expiresAt: c.expiresAt?.toISOString() ?? null,
        maxUses: c.maxUses,
        useCount: c.useCount,
        revokedAt: c.revokedAt?.toISOString() ?? null,
      })) : [],
    });
  });
}

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (user.role !== "COMPANY_ADMIN" && user.role !== "MANAGER") {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const parsed = createEmployeeSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
    const body = parsed.data;
    if (user.role !== "COMPANY_ADMIN" && body.role === "COMPANY_ADMIN") {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const email = body.email.toLowerCase();
    const exists = await db.user.findUnique({ where: { email } });
    if (exists) return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });

    const role = VALID_ROLES.includes(body.role as Role) ? (body.role as Role) : "VIEWER";
    const code = `NC-EMP-${new Date().getFullYear()}-${randomBytes(8).toString("hex").toUpperCase()}`;
    const passwordHash = hashPassword(randomBytes(32).toString("base64url"));
    const { employee, invite } = await db.$transaction(async (tx) => {
      const employee = await tx.user.create({
        data: {
          companyId: user.companyId,
          name: body.name,
          email,
          passwordHash,
          role,
          department: body.department || "Sustainability",
          status: "PENDING",
        },
      });
      const invite = await tx.inviteCode.create({
        data: {
          companyId: user.companyId,
          code,
          createdBy: user.id,
          usedById: employee.id,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60_000),
        },
      });
      return { employee, invite };
    });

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
      invite: {
        id: invite.id,
        code: invite.code,
        used: false,
        createdAt: invite.createdAt.toISOString(),
        expiresAt: invite.expiresAt?.toISOString() ?? null,
        maxUses: invite.maxUses,
        useCount: invite.useCount,
        revokedAt: invite.revokedAt?.toISOString() ?? null,
      },
    });
  });
}
