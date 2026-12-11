import { db } from "@/lib/db";
import { evaluateHealth } from "@/lib/server/health";
import {
  accountAuthConfigurationError,
  adminAuthConfigurationError,
} from "@/lib/server/supabase-auth";

export async function GET() {
  const result = await evaluateHealth({
    pingDatabase: async () => {
      await db.$queryRaw`SELECT 1`;
    },
    checkSchemaReady: async () => {
      await db.company.findFirst({ select: { id: true } });
    },
    isAuthConfigured: () => accountAuthConfigurationError() === null,
    isAdminAuthConfigured: () => adminAuthConfigurationError() === null,
    isAiConfigured: () => Boolean(process.env.GEMINI_API_KEY?.trim()),
  });

  return Response.json(result.body, { status: result.status });
}
