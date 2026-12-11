import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { SESSION_MAX_AGE } from "@/lib/auth/crypto";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { executeEmployeeRegistration } from "@/lib/server/auth-registration";
import {
  accountAuthConfigurationError,
  adminAuthConfigurationError,
  createSupabaseAuthClient,
  getMissingRegistrationEnvVars,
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

  const email = body.email.toLowerCase();
  const code = body.code.toUpperCase();

  const result = await executeEmployeeRegistration(email, {
    getConfigError: () => {
      const error = accountAuthConfigurationError() ?? adminAuthConfigurationError();
      return error ? { error, missing: getMissingRegistrationEnvVars() } : null;
    },
    consumeRateLimit: (targetEmail) => {
      const emailHash = createHash("sha256").update(targetEmail).digest("hex");
      return consumeRateLimit(`auth-register-employee:${emailHash}`, { limit: 5, windowMs: 60 * 60_000 });
    },
    validateInvitePrecheck: async () => {
      const invite = await db.inviteCode.findUnique({ where: { code } });
      const now = new Date();
      if (
        !invite ||
        invite.usedAt ||
        invite.revokedAt ||
        (invite.expiresAt !== null && invite.expiresAt <= now) ||
        invite.useCount >= invite.maxUses
      ) {
        return "INVALID_CODE";
      }

      const existing = await db.user.findUnique({ where: { email } });
      if (invite.usedById) {
        if (existing?.id !== invite.usedById || existing.status !== "PENDING" || existing.authUserId) {
          return "INVALID_CODE";
        }
      } else if (existing) {
        return "EMAIL_TAKEN";
      }
      return null;
    },
    signUpWithSupabase: async (targetEmail) => {
      const { data, error } = await createSupabaseAuthClient().auth.signUp({
        email: targetEmail,
        password: body.password,
        options: {
          data: { full_name: body.name },
          emailRedirectTo: process.env.NEXT_PUBLIC_SITE_URL?.trim(),
        },
      });
      return { user: data.user, session: data.session, error };
    },
    registerInvitedEmployee: (authUserId) =>
      registerInvitedEmployee({
        code,
        email,
        name: body.name,
        authUserId,
      }),
    isEmailUniqueError: (error) => isUniqueConstraintError(error, "email"),
    removeSupabaseAuthUser,
    serializeSessionUser: (created) => {
      if ("error" in created) {
        throw new Error("Unexpected registration error during serialization.");
      }
      return serializeSessionUser({ ...created.user, company: created.company });
    },
    setSessionCookie: async (sessionUser) => {
      await setSessionCookie(
        sessionUser as { id: string; companyId: string; role: string },
        SESSION_MAX_AGE,
      );
    },
  });

  return Response.json(result.body, { status: result.status });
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
