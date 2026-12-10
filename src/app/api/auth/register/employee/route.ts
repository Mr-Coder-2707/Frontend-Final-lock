import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, signToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth/crypto";
import { consumeRateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  code: z.string().trim().min(4).max(64),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

const authUnavailableInProduction = process.env.NODE_ENV === "production";

export async function POST(req: Request) {
  if (authUnavailableInProduction) {
    return Response.json({ error: "AUTH_UNAVAILABLE" }, { status: 503 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const body = parsed.data;
  if (body.password.length < 12) return Response.json({ error: "WEAK_PASSWORD" }, { status: 400 });
  const email = body.email.toLowerCase();
  const emailHash = createHash("sha256").update(email).digest("hex");
  if (!(await consumeRateLimit(`auth-register-employee:${emailHash}`, { limit: 5, windowMs: 60 * 60_000 }))) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const passwordHash = hashPassword(body.password);
  const result = await db.$transaction(async (tx) => {
    const invite = await tx.inviteCode.findUnique({ where: { code: body.code.toUpperCase() } });
    const now = new Date();
    if (
      !invite ||
      invite.usedAt ||
      invite.revokedAt ||
      (invite.expiresAt !== null && invite.expiresAt <= now) ||
      invite.useCount >= invite.maxUses
    ) return { error: "INVALID_CODE" as const };

    const existing = await tx.user.findUnique({ where: { email } });
    if (invite.usedById) {
      if (existing?.id !== invite.usedById || existing.status !== "PENDING") {
        return { error: "INVALID_CODE" as const };
      }
    } else {
      if (existing) return { error: "EMAIL_TAKEN" as const };
    }

    const claimed = await tx.inviteCode.updateMany({
      where: {
        id: invite.id,
        usedAt: null,
        revokedAt: null,
        useCount: { lt: invite.maxUses },
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      data: {
        useCount: { increment: 1 },
        ...(invite.useCount + 1 >= invite.maxUses ? { usedAt: now } : {}),
      },
    });
    if (claimed.count !== 1) return { error: "INVALID_CODE" as const };

    const user = invite.usedById
      ? await tx.user.update({
          where: { id: invite.usedById },
          data: { name: body.name, passwordHash },
        })
      : await tx.user.create({
          data: {
            companyId: invite.companyId,
            name: body.name,
            email,
            passwordHash,
            role: "ANALYST",
            department: "Sustainability",
            status: "PENDING",
          },
        });
    const company = await tx.company.findUnique({ where: { id: user.companyId } });
    if (!company) throw new Error("Invitation references a missing company.");
    return { user, company };
  });
  if ("error" in result) {
    return Response.json({ error: result.error }, { status: result.error === "EMAIL_TAKEN" ? 409 : 400 });
  }
  const { user, company } = result;

  // Pending users get a session but the UI shows an "awaiting approval" state.
  const token = signToken({ sub: user.id, companyId: user.companyId, role: user.role }, SESSION_MAX_AGE);
  const store = await (await import("next/headers")).cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });

  return Response.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    status: user.status,
    preferences: {},
    companyId: user.companyId,
    company: {
      id: company.id,
      name: company.name,
      industry: company.industry,
      location: company.location,
      size: company.size,
      taxRegistration: company.taxRegistration,
      employeeCount: company.employeeCount,
      facilityNumbers: JSON.parse(company.facilityNumbers) as string[],
      createdAt: company.createdAt.toISOString(),
    },
  });
}
