import "server-only";
import { createClient } from "@supabase/supabase-js";

export function getMissingAuthEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()) {
    missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }
  if ((process.env.AUTH_SECRET?.trim().length ?? 0) < 32) {
    missing.push("AUTH_SECRET");
  }
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  if (!databaseUrl.startsWith("postgresql://") && !databaseUrl.startsWith("postgres://")) {
    missing.push("DATABASE_URL");
  }
  return missing;
}

export function accountAuthConfigurationError(): string | null {
  const missing = getMissingAuthEnvVars();
  if (
    missing.includes("NEXT_PUBLIC_SUPABASE_URL") ||
    missing.includes("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") ||
    missing.includes("AUTH_SECRET")
  ) {
    return "AUTH_NOT_CONFIGURED";
  }
  if (missing.includes("DATABASE_URL")) return "DATABASE_NOT_CONFIGURED";
  return null;
}

export function getMissingAdminEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (!process.env.SUPABASE_SECRET_KEY?.trim()) {
    missing.push("SUPABASE_SECRET_KEY");
  }
  return missing;
}

export function adminAuthConfigurationError(): string | null {
  return getMissingAdminEnvVars().length > 0 ? "AUTH_NOT_CONFIGURED" : null;
}

export function getMissingRegistrationEnvVars(): string[] {
  return [...new Set([...getMissingAuthEnvVars(), ...getMissingAdminEnvVars()])];
}

export function registrationConfigurationErrorResponse(): Response | null {
  const authError = accountAuthConfigurationError() ?? adminAuthConfigurationError();
  if (!authError) return null;
  return Response.json(
    { error: authError, missing: getMissingRegistrationEnvVars() },
    { status: 503 },
  );
}

export function authConfigurationErrorResponse(): Response | null {
  const code = accountAuthConfigurationError();
  if (!code) return null;
  return Response.json({ error: code, missing: getMissingAuthEnvVars() }, { status: 503 });
}

export function createSupabaseAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) {
    throw new Error("Supabase auth client is not configured.");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

export type SupabaseAuthStorage = {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
  isServer?: boolean;
};

export function createSupabasePkceAuthClient(storage: SupabaseAuthStorage) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) throw new Error("Supabase auth client is not configured.");
  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
      flowType: "pkce",
      storage,
    },
  });
}

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) {
    throw new Error("Supabase admin client is not configured.");
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

export async function removeSupabaseAuthUser(userId: string): Promise<boolean> {
  const { error } = await createSupabaseAdminClient().auth.admin.deleteUser(userId);
  if (!error) return true;
  if (error.status === 404 || error.code?.toLowerCase() === "user_not_found") return true;
  console.error("[auth] failed to remove Supabase user:", error.code ?? error.message);
  return false;
}
