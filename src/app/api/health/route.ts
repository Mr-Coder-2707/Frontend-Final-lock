import { db } from "@/lib/db";
import { evaluateHealth } from "@/lib/server/health";
import {
  accountAuthConfigurationError,
  adminAuthConfigurationError,
} from "@/lib/server/supabase-auth";
import { getAuthModeStatus } from "@/lib/auth/mode";

export async function GET() {
  const authMode = getAuthModeStatus();
  if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
  const result = await evaluateHealth({
    pingDatabase: async () => {
      await db.$queryRaw`SELECT 1`;
    },
    checkSchemaReady: async () => {
      await db.company.findFirst({ select: { id: true } });
    },
    isAuthConfigured: () => authMode.mode === "local" || (authMode.mode === "supabase" && accountAuthConfigurationError() === null),
    isAdminAuthConfigured: () => authMode.mode === "local" || (authMode.mode === "supabase" && adminAuthConfigurationError() === null),
    isAiConfigured: () => Boolean(process.env.GEMINI_API_KEY?.trim()),
  });

  return Response.json({ ...result.body, authMode: authMode.mode }, { status: result.status });
}
