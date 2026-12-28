import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword, SESSION_MAX_AGE, SESSION_MAX_AGE_REMEMBER, verifyPassword } from "@/lib/auth/crypto";
import { serializeSessionUser } from "@/lib/auth/session";
import { setLocalSessionCookie } from "@/lib/auth/session-cookie";
import { consumeRateLimit } from "@/lib/server/rate-limit";

export async function localLogin(email: string, password: string, remember = false): Promise<Response> {
  try {
    const emailHash = createHash("sha256").update(email).digest("hex");
    if (!await consumeRateLimit(`auth-login:${emailHash}`, { limit: 10, windowMs: 15 * 60_000 })) {
      return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
    }
    const user = await db.user.findUnique({ where: { email }, include: { company: true } });
    if (!user?.passwordHash || !await verifyPassword(password, user.passwordHash)) {
      return Response.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
    }
    if (user.status !== "ACTIVE") {
      return Response.json({ error: user.status === "PENDING" ? "ACCOUNT_PENDING" : "ACCOUNT_INACTIVE" }, { status: 403 });
    }
    const sessionUser = serializeSessionUser(user);
    await setLocalSessionCookie(sessionUser, remember ? SESSION_MAX_AGE_REMEMBER : SESSION_MAX_AGE);
    return Response.json(sessionUser);
  } catch (error) {
    console.error("[auth/login] local authentication failed:", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "AUTH_SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}

export async function registerLocalCompany(input: {
  company: { name: string; industry: string; taxRegistration?: string; location: string; size: string; employeeCount: number; facilityNumbers: string[] };
  admin: { name: string; email: string; password: string };
}): Promise<Response> {
  const email = input.admin.email.toLowerCase();
  try {
    const emailHash = createHash("sha256").update(email).digest("hex");
    if (!await consumeRateLimit(`auth-register-company:${emailHash}`, { limit: 5, windowMs: 60 * 60_000 })) {
      return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
    }
    const companyName = input.company.name.trim();
    const taxRegistration = input.company.taxRegistration?.trim().toUpperCase() || null;
    const existingUser = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (existingUser) return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
    const existingCompany = await db.company.findUnique({ where: { name: companyName }, select: { id: true } });
    if (existingCompany) return Response.json({ error: "COMPANY_TAKEN" }, { status: 409 });
    if (taxRegistration && await db.company.findUnique({ where: { taxRegistration }, select: { id: true } })) {
      return Response.json({ error: "TAX_REGISTRATION_TAKEN" }, { status: 409 });
    }
    const passwordHash = await hashPassword(input.admin.password);
    const created = await db.$transaction(async (tx) => {
      const company = await tx.company.create({ data: {
        name: companyName,
        industry: input.company.industry,
        location: input.company.location,
        size: input.company.size,
        taxRegistration,
        employeeCount: input.company.employeeCount,
        facilityNumbers: JSON.stringify([...new Set(input.company.facilityNumbers)]),
      } });
      const user = await tx.user.create({ data: {
        companyId: company.id,
        authUserId: null,
        name: input.admin.name.trim(),
        email,
        passwordHash,
        role: "COMPANY_ADMIN",
        department: "Administration",
        status: "ACTIVE",
      } });
      return { user, company };
    });
    const sessionUser = serializeSessionUser({ ...created.user, company: created.company });
    await setLocalSessionCookie(sessionUser);
    return Response.json({ user: sessionUser, email, emailConfirmationRequired: false }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const target = "meta" in error && error.meta && typeof error.meta === "object" && "target" in error.meta ? error.meta.target : undefined;
      const columns = Array.isArray(target) ? target.join(",") : String(target ?? "");
      return Response.json({ error: columns.includes("taxRegistration") ? "TAX_REGISTRATION_TAKEN" : columns.includes("name") ? "COMPANY_TAKEN" : "EMAIL_TAKEN" }, { status: 409 });
    }
    console.error("[auth/register/company] local registration failed:", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "ACCOUNT_SETUP_FAILED" }, { status: 503 });
  }
}

export async function registerLocalEmployee(input: {
  code: string;
  name: string;
  email: string;
  password: string;
}): Promise<Response> {
  const email = input.email.toLowerCase();
  try {
    const emailHash = createHash("sha256").update(email).digest("hex");
    if (!await consumeRateLimit(`auth-register-employee:${emailHash}`, { limit: 5, windowMs: 60 * 60_000 })) {
      return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
    }
    const passwordHash = await hashPassword(input.password);
    const result = await db.$transaction(async (tx) => {
      const invite = await tx.inviteCode.findUnique({ where: { code: input.code } });
      const now = new Date();
      if (!invite || invite.usedAt || invite.revokedAt || (invite.expiresAt && invite.expiresAt <= now) || invite.useCount >= invite.maxUses) {
        return { error: "INVALID_CODE" as const };
      }
      const existing = await tx.user.findUnique({ where: { email } });
      if (existing && (invite.usedById !== existing.id || existing.status === "INACTIVE" ||
        (existing.status !== "PENDING" && !(existing.status === "ACTIVE" && existing.authUserId && !existing.passwordHash)))) {
        return { error: "EMAIL_TAKEN" as const };
      }
      if (invite.usedById && (!existing || existing.id !== invite.usedById)) {
        return { error: "INVALID_CODE" as const };
      }
      const claimed = await tx.inviteCode.updateMany({
        where: { id: invite.id, usedAt: null, revokedAt: null, useCount: { lt: invite.maxUses }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        data: { useCount: { increment: 1 }, ...(invite.useCount + 1 >= invite.maxUses ? { usedAt: now } : {}) },
      });
      if (claimed.count !== 1) return { error: "INVALID_CODE" as const };
      const user = existing
        ? await tx.user.update({ where: { id: existing.id }, data: { name: input.name.trim(), authUserId: null, passwordHash, status: "ACTIVE" } })
        : await tx.user.create({ data: { companyId: invite.companyId, name: input.name.trim(), email, authUserId: null, passwordHash, role: "ANALYST", department: "Sustainability", status: "ACTIVE" } });
      const company = await tx.company.findUnique({ where: { id: user.companyId } });
      if (!company) throw new Error("Invitation references a missing company.");
      return { user, company };
    });
    if ("error" in result) return Response.json({ error: result.error }, { status: result.error === "EMAIL_TAKEN" ? 409 : 400 });
    const sessionUser = serializeSessionUser({ ...result.user, company: result.company });
    await setLocalSessionCookie(sessionUser);
    return Response.json({ user: sessionUser, email, emailConfirmationRequired: false }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
    console.error("[auth/register/employee] local registration failed:", error instanceof Error ? error.name : "unknown error");
    return Response.json({ error: "ACCOUNT_SETUP_FAILED" }, { status: 503 });
  }
}
