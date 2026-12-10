import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword, SESSION_MAX_AGE, SESSION_MAX_AGE_REMEMBER } from "@/lib/auth/crypto";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { mapSupabaseAuthError } from "@/lib/auth/supabase-errors";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { serializeSessionUser } from "@/lib/auth/session";
import { accountAuthConfigurationError, createSupabaseAuthClient } from "@/lib/server/supabase-auth";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
  remember: z.boolean().optional(),
});

export async function POST(req: Request) {
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const body = parsed.data;
  if (process.env.NODE_ENV === "production") {
    const configurationError = accountAuthConfigurationError();
    if (configurationError) return Response.json({ error: configurationError }, { status: 503 });
  }

  const email = body.email.toLowerCase();
  const emailHash = createHash("sha256").update(email).digest("hex");
  if (!(await consumeRateLimit(`auth-login:${emailHash}`, { limit: 10, windowMs: 15 * 60_000 }))) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  if (process.env.NODE_ENV === "production") {
    const { data, error } = await createSupabaseAuthClient().auth.signInWithPassword({
      email,
      password: body.password,
    });
    if (error) {
      const failure = mapSupabaseAuthError(error);
      return Response.json({ error: failure.code }, { status: failure.status });
    }
    if (!data.user) return Response.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });

    const user = await db.user.findUnique({
      where: { authUserId: data.user.id },
      include: { company: true },
    });
    if (!user) {
      return Response.json({ error: "ACCOUNT_PROFILE_NOT_FOUND" }, { status: 503 });
    }
    if (user.status === "INACTIVE") {
      return Response.json({ error: "ACCOUNT_INACTIVE" }, { status: 403 });
    }

    const maxAge = body.remember ? SESSION_MAX_AGE_REMEMBER : SESSION_MAX_AGE;
    const sessionUser = serializeSessionUser(user);
    await setSessionCookie(sessionUser, maxAge);
    return Response.json(sessionUser);
  }

  const user = await db.user.findUnique({
    where: { email },
    include: { company: true },
  });
  if (!user || !verifyPassword(body.password, user.passwordHash ?? "")) {
    return Response.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  }
  if (user.status === "INACTIVE") {
    return Response.json({ error: "ACCOUNT_INACTIVE" }, { status: 403 });
  }

  const maxAge = body.remember ? SESSION_MAX_AGE_REMEMBER : SESSION_MAX_AGE;
  await setSessionCookie(user, maxAge);

  return Response.json(serializeSessionUser(user));
}
