import { mapSupabaseAuthError } from "../auth/supabase-errors.ts";

export type LoginInput = {
  email: string;
  password: string;
  remember?: boolean;
};

export type LoginUserRecord = {
  id: string;
  companyId: string;
  role: string;
  status: string;
};

export type LoginDeps<TUser extends LoginUserRecord, TSessionUser> = {
  getConfigError: () => { error: string; missing: string[] } | null;
  consumeRateLimit: (email: string) => Promise<boolean>;
  signInWithSupabase: (
    email: string,
    password: string,
  ) => Promise<{ user: { id: string; email_confirmed_at?: string | null } | null; error: { code?: string; status?: number } | null }>;
  findUserByAuthId: (authUserId: string) => Promise<TUser | null>;
  serializeUser: (user: TUser) => TSessionUser;
  setSessionCookie: (user: TSessionUser, maxAge: number) => Promise<void>;
  maxAgeDefault: number;
  maxAgeRemember: number;
};

export type LoginResult<TSessionUser> =
  | { status: 200; body: TSessionUser }
  | { status: 401 | 403 | 429 | 503; body: { error: string; missing?: string[] } };

function logForbiddenLogin(stage: "supabase_auth" | "local_profile", reason: string) {
  if (process.env.NODE_ENV !== "development") return;
  console.warn("[auth/login] development 403 diagnostic", { stage, reason });
}

/**
 * Authenticates a user via Supabase Auth and maps the verified identity
 * strictly by `authUserId` to an active CARBONA database user.
 */
export async function executeLogin<TUser extends LoginUserRecord, TSessionUser>(
  input: LoginInput,
  deps: LoginDeps<TUser, TSessionUser>,
): Promise<LoginResult<TSessionUser>> {
  const configError = deps.getConfigError();
  if (configError) {
    return { status: 503, body: configError };
  }

  const email = input.email.toLowerCase();

  try {
    const allowed = await deps.consumeRateLimit(email);
    if (!allowed) {
      return { status: 429, body: { error: "RATE_LIMITED" } };
    }
  } catch (error) {
    console.error(
      "[auth/login] rate-limit check failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "DATABASE_UNAVAILABLE" } };
  }

  let authResult: { user: { id: string; email_confirmed_at?: string | null } | null; error: { code?: string; status?: number } | null };
  try {
    authResult = await deps.signInWithSupabase(email, input.password);
  } catch (error) {
    console.error(
      "[auth/login] Supabase sign-in failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "AUTH_PROVIDER_ERROR" } };
  }

  if (authResult.error) {
    const failure = mapSupabaseAuthError(authResult.error);
    if (failure.status === 403) logForbiddenLogin("supabase_auth", failure.code);
    return { status: failure.status as 401 | 403 | 429 | 503, body: { error: failure.code } };
  }
  if (!authResult.user) {
    return { status: 401, body: { error: "INVALID_CREDENTIALS" } };
  }
  if (!authResult.user.email_confirmed_at) {
    return { status: 403, body: { error: "EMAIL_NOT_CONFIRMED" } };
  }

  let user: TUser | null;
  try {
    user = await deps.findUserByAuthId(authResult.user.id);
  } catch (error) {
    console.error(
      "[auth/login] database user lookup failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "DATABASE_UNAVAILABLE" } };
  }

  if (!user) {
    logForbiddenLogin("local_profile", "ACCOUNT_PROFILE_NOT_FOUND");
    return { status: 403, body: { error: "ACCOUNT_PROFILE_NOT_FOUND" } };
  }
  if (user.status !== "ACTIVE") {
    const code = user.status === "PENDING" ? "ACCOUNT_PENDING" : "ACCOUNT_INACTIVE";
    logForbiddenLogin("local_profile", code);
    return { status: 403, body: { error: code } };
  }

  const maxAge = input.remember ? deps.maxAgeRemember : deps.maxAgeDefault;
  const sessionUser = deps.serializeUser(user);
  await deps.setSessionCookie(sessionUser, maxAge);
  return { status: 200, body: sessionUser };
}
