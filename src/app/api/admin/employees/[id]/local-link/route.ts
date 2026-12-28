import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { getAuthModeStatus } from "@/lib/auth/mode";

type Params = { params: Promise<{ id: string }> };

/** Issues a one-use invitation to link an imported identity to a local password. */
export async function POST(_request: Request, { params }: Params) {
  const mode = getAuthModeStatus();
  if (mode.error) return Response.json({ error: mode.error }, { status: 503 });
  if (mode.mode !== "local") return Response.json({ error: "LOCAL_LINK_ONLY" }, { status: 404 });
  return withSession(async (user) => {
    if (user.role !== "COMPANY_ADMIN") return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    const { id } = await params;
    const target = await db.user.findFirst({ where: { id, companyId: user.companyId }, select: { id: true, status: true, authUserId: true, passwordHash: true } });
    if (!target) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    if (target.status === "INACTIVE" || target.passwordHash) return Response.json({ error: "LOCAL_LINK_NOT_ALLOWED" }, { status: 409 });
    const code = `LC-${new Date().getFullYear()}-${randomBytes(18).toString("base64url")}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);
    await db.$transaction(async (tx) => {
      await tx.inviteCode.updateMany({ where: { companyId: user.companyId, usedById: target.id, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.inviteCode.create({ data: { companyId: user.companyId, code, createdBy: user.id, usedById: target.id, expiresAt } });
    });
    return Response.json({ code, expiresAt: expiresAt.toISOString() }, { status: 201 });
  });
}
