import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, SESSION_MAX_AGE } from "@/lib/auth/crypto";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { mapSupabaseAuthError } from "@/lib/auth/supabase-errors";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import {
  accountAuthConfigurationError,
  createSupabaseAuthClient,
  removeSupabaseAuthUser,
} from "@/lib/server/supabase-auth";
import { serializeSessionUser } from "@/lib/auth/session";

const schema = z.object({
  code: z.string().trim().min(4).max(64),
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const body = parsed.data;
  if (body.password.length < 12) return Response.json({ error: "WEAK_PASSWORD" }, { status: 400 });
  if (process.env.NODE_ENV === "production") {
    const configurationError = accountAuthConfigurationError();
    if (configurationError) return Response.json({ error: configurationError }, { status: 503 });
  }

  const email = body.email.toLowerCase();
  const emailHash = createHash("sha256").update(email).digest("hex");
  if (!(await consumeRateLimit(`auth-register-employee:${emailHash}`, { limit: 5, windowMs: 60 * 60_000 }))) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  if (process.env.NODE_ENV === "production") {
    const code = body.code.toUpperCase();
    const invite = await db.inviteCode.findUnique({ where: { code } });
    const now = new Date();
    if (
      !invite ||
      invite.usedAt ||
      invite.revokedAt ||
      (invite.expiresAt !== null && invite.expiresAt <= now) ||
      invite.useCount >= invite.maxUses
    ) return Response.json({ error: "INVALID_CODE" }, { status: 400 });

    const existing = await db.user.findUnique({ where: { email } });
    if (invite.usedById) {
      if (existing?.id !== invite.usedById || existing.status !== "PENDING" || existing.authUserId) {
        return Response.json({ error: "INVALID_CODE" }, { status: 400 });
      }
    } else if (existing) {
      return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
    }

    const supabase = createSupabaseAuthClient();
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password: body.password,
      options: {
        data: { full_name: body.name },
        emailRedirectTo: process.env.NEXT_PUBLIC_SITE_URL?.trim(),
      },
    });
    if (authError) {
      const failure = mapSupabaseAuthError(authError);
      return Response.json({ error: failure.code }, { status: failure.status });
    }
    if (!authData.user || authData.user.identities?.length === 0) {
      return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
    }

    let result: Awaited<ReturnType<typeof registerInvitedEmployee>>;
    try {
      result = await registerInvitedEmployee({
        code,
        email,
        name: body.name,
        authUserId: authData.user.id,
      });
    } catch (error) {
      try {
        await removeSupabaseAuthUser(authData.user.id);
      } catch (cleanupError) {
        console.error("[auth] failed to roll back Supabase signup:", cleanupError);
      }
      if (isUniqueConstraintError(error, "email")) {
        return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
      }
      console.error("[auth] failed to create invited employee profile:", error);
      return Response.json({ error: "ACCOUNT_SETUP_FAILED" }, { status: 503 });
    }
    if ("error" in result) {
      try {
        await removeSupabaseAuthUser(authData.user.id);
      } catch (cleanupError) {
        console.error("[auth] failed to roll back Supabase signup:", cleanupError);
      }
      return Response.json(
        { error: result.error },
        { status: result.error === "EMAIL_TAKEN" ? 409 : 400 },
      );
    }

    const sessionUser = serializeSessionUser({ ...result.user, company: result.company });
    if (authData.session) await setSessionCookie(sessionUser, SESSION_MAX_AGE);
    return Response.json({
      user: authData.session ? sessionUser : null,
      email,
      emailConfirmationRequired: !authData.session,
    }, { status: 201 });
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
  await setSessionCookie(user, SESSION_MAX_AGE);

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

async function registerInvitedEmployee({
  code,
  email,
  name,
  authUserId,
}: {
  code: string;
  email: string;
  name: string;
  authUserId: string;
}) {
  return db.$transaction(async (tx) => {
    const invite = await tx.inviteCode.findUnique({ where: { code } });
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
      if (existing?.id !== invite.usedById || existing.status !== "PENDING" || existing.authUserId) {
        return { error: "INVALID_CODE" as const };
      }
    } else if (existing) {
      return { error: "EMAIL_TAKEN" as const };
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
          data: { name, authUserId, passwordHash: null },
        })
      : await tx.user.create({
          data: {
            companyId: invite.companyId,
            authUserId,
            name,
            email,
            passwordHash: null,
            role: "ANALYST",
            department: "Sustainability",
            status: "PENDING",
          },
        });
    const company = await tx.company.findUnique({ where: { id: user.companyId } });
    if (!company) throw new Error("Invitation references a missing company.");
    return { user, company };
  });
}

function isUniqueConstraintError(error: unknown, field: string): boolean {
  if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "P2002") return false;
  if (!("meta" in error) || typeof error.meta !== "object" || error.meta === null || !("target" in error.meta)) {
    return false;
  }
  const target = error.meta.target;
  return Array.isArray(target)
    ? target.includes(field)
    : typeof target === "string" && target.includes(field);
}
