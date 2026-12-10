import "server-only";
import { createClient } from "@supabase/supabase-js";

export function accountAuthConfigurationError(): string | null {
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  const postgresDatabase = databaseUrl.startsWith("postgresql://") || databaseUrl.startsWith("postgres://");
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    !process.env.SUPABASE_SECRET_KEY?.trim() ||
    (process.env.AUTH_SECRET?.trim().length ?? 0) < 32
  ) {
    return "AUTH_NOT_CONFIGURED";
  }
  if (!postgresDatabase) return "DATABASE_NOT_CONFIGURED";
  return null;
}

export function createSupabaseAuthClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!.trim(),
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
}

export function createSupabaseAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
    process.env.SUPABASE_SECRET_KEY!.trim(),
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
}

export async function removeSupabaseAuthUser(userId: string): Promise<boolean> {
  const { error } = await createSupabaseAdminClient().auth.admin.deleteUser(userId);
  if (!error) return true;
  console.error("[auth] failed to remove Supabase user after profile creation failure:", error.code ?? error.message);
  return false;
}
