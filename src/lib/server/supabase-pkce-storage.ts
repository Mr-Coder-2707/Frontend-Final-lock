import type { cookies } from "next/headers";
import type { SupabaseAuthStorage } from "./supabase-auth.ts";

export const SUPABASE_PKCE_COOKIE = "carbona_supabase_pkce";

type CookieStore = Awaited<ReturnType<typeof cookies>>;

export function createSupabasePkceStorage(cookieStore: CookieStore): SupabaseAuthStorage {
  const cookieOptions = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60,
  };
  return {
    isServer: true,
    getItem: (key) => key.endsWith("-code-verifier") ? cookieStore.get(SUPABASE_PKCE_COOKIE)?.value ?? null : null,
    setItem: (key, value) => {
      if (key.endsWith("-code-verifier")) cookieStore.set(SUPABASE_PKCE_COOKIE, value, cookieOptions);
    },
    removeItem: (key) => {
      if (key.endsWith("-code-verifier")) cookieStore.delete(SUPABASE_PKCE_COOKIE);
    },
  };
}

