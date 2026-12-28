import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { SESSION_MAX_AGE, SESSION_MAX_AGE_REMEMBER } from "@/lib/auth/crypto";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { serializeSessionUser } from "@/lib/auth/session";
import { isSameOriginMutation } from "@/lib/auth/csrf";
import { getAuthModeStatus } from "@/lib/auth/mode";
import { localLogin } from "@/lib/server/local-auth";
import { executeLogin } from "@/lib/server/auth-login";
import {
  accountAuthConfigurationError,
  createSupabaseAuthClient,
  getMissingAuthEnvVars,
} from "@/lib/server/supabase-auth";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
  remember: z.boolean().optional(),
});

export async function POST(req: Request) {
  if (!isSameOriginMutation(req)) return Response.json({ error: "FORBIDDEN_ORIGIN" }, { status: 403 });
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const body = parsed.data;

  const authMode = getAuthModeStatus();
  if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
  if (authMode.mode === "local") return localLogin(body.email.toLowerCase(), body.password, body.remember);

  const result = await executeLogin(body, {
    getConfigError: () => {
      const error = accountAuthConfigurationError();
      return error ? { error, missing: getMissingAuthEnvVars() } : null;
    },
    consumeRateLimit: (email) => {
      const emailHash = createHash("sha256").update(email).digest("hex");
      return consumeRateLimit(`auth-login:${emailHash}`, { limit: 10, windowMs: 15 * 60_000 });
    },
    signInWithSupabase: async (email, password) => {
      const { data, error } = await createSupabaseAuthClient().auth.signInWithPassword({
        email,
        password,
      });
      return { user: data.user, error };
    },
    findUserByAuthId: (authUserId) =>
      db.user.findUnique({
        where: { authUserId },
        include: { company: true },
      }),
    serializeUser: serializeSessionUser,
    setSessionCookie,
    maxAgeDefault: SESSION_MAX_AGE,
    maxAgeRemember: SESSION_MAX_AGE_REMEMBER,
  });

  return Response.json(result.body, { status: result.status });
}
