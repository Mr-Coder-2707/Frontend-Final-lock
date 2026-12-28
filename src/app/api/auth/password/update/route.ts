import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { verifyPasswordRecoveryGrant } from "@/lib/auth/password-recovery";
import { isSameOriginMutation } from "@/lib/auth/csrf";
import { createSupabaseAdminClient } from "@/lib/server/supabase-auth";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { finishPasswordReset } from "@/lib/server/password-reset";
import { getAuthModeStatus } from "@/lib/auth/mode";

const schema = z.object({ password: z.string().min(12).max(128) });
const RECOVERY_COOKIE = "carbona_password_recovery";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ error: "FORBIDDEN_ORIGIN" }, { status: 403 });
  const authMode = getAuthModeStatus();
  if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
  if (authMode.mode === "local") return Response.json({ error: "LOCAL_PASSWORD_RESET_UNAVAILABLE" }, { status: 400 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });

  const cookieStore = await cookies();
  const grant = cookieStore.get(RECOVERY_COOKIE)?.value;
  const authUserId = grant ? verifyPasswordRecoveryGrant(grant) : null;
  if (!authUserId) {
    cookieStore.delete(RECOVERY_COOKIE);
    return Response.json({ error: "RECOVERY_LINK_INVALID" }, { status: 401 });
  }

  try {
    const grantHash = createHash("sha256").update(grant!).digest("hex");
    if (!(await consumeRateLimit(`auth-password-update:${grantHash}`, { limit: 1, windowMs: 10 * 60_000 }))) {
      cookieStore.delete(RECOVERY_COOKIE);
      return Response.json({ error: "RECOVERY_LINK_INVALID" }, { status: 401 });
    }
    const result = await finishPasswordReset(grant, parsed.data.password, {
      verifyGrant: verifyPasswordRecoveryGrant,
      updatePassword: async (subject, password) => {
        const { error } = await createSupabaseAdminClient().auth.admin.updateUserById(subject, { password });
        if (error) console.warn("[auth/password-reset] Supabase update failed:", error.code ?? "unknown");
        return !error;
      },
    });
    if (result === "invalid") {
      cookieStore.delete(RECOVERY_COOKIE);
      return Response.json({ error: "RECOVERY_LINK_INVALID" }, { status: 401 });
    }
    if (result === "failed") return Response.json({ error: "PASSWORD_UPDATE_FAILED" }, { status: 503 });
    cookieStore.delete(RECOVERY_COOKIE);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[auth/password-reset] update unavailable:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "AUTH_SERVICE_UNAVAILABLE" }, { status: 503 });
  }
}
