import { mapSupabaseAuthError } from "../auth/supabase-errors.ts";

export type ConfigError = { error: string; missing: string[] } | null;

export type RegistrationResponse =
  | {
      status: 201;
      body: {
        user: Record<string, unknown> | null;
        email: string;
        emailConfirmationRequired: boolean;
      };
    }
  | {
      status: 400 | 409 | 429 | 503;
      body: { error: string; missing?: string[]; cleanupPending?: boolean };
    };

export type RollbackDeps = {
  removeSupabaseAuthUser: (authUserId: string) => Promise<boolean>;
};

async function rollbackSupabaseSignup(authUserId: string, deps: RollbackDeps): Promise<boolean> {
  try {
    const removed = await deps.removeSupabaseAuthUser(authUserId);
    if (!removed) {
      console.error("[auth/register] Supabase rollback failed: removeSupabaseAuthUser returned false");
    }
    return removed;
  } catch (error) {
    console.error(
      "[auth/register] Supabase rollback failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return false;
  }
}

export type CompanyRegistrationDeps<TCreated> = RollbackDeps & {
  getConfigError: () => ConfigError;
  consumeRateLimit: (email: string) => Promise<boolean>;
  checkExistingConflicts: (email: string) => Promise<"EMAIL_TAKEN" | "COMPANY_TAKEN" | "TAX_REGISTRATION_TAKEN" | null>;
  signUpWithSupabase: (
    email: string,
  ) => Promise<{
    user: { id: string; identities?: unknown[] } | null;
    session: unknown | null;
    error: { code?: string; status?: number } | null;
  }>;
  createCompanyAndAdmin: (authUserId: string) => Promise<TCreated>;
  classifyPersistenceError: (error: unknown) => "COMPANY_TAKEN" | "EMAIL_TAKEN" | "TAX_REGISTRATION_TAKEN" | null;
  serializeSessionUser: (created: TCreated) => Record<string, unknown>;
  setSessionCookie: (sessionUser: Record<string, unknown>) => Promise<void>;
};

export async function executeCompanyRegistration<TCreated>(
  email: string,
  deps: CompanyRegistrationDeps<TCreated>,
): Promise<RegistrationResponse> {
  const configError = deps.getConfigError();
  if (configError) {
    return { status: 503, body: configError };
  }

  try {
    if (!(await deps.consumeRateLimit(email))) {
      return { status: 429, body: { error: "RATE_LIMITED" } };
    }
    const conflict = await deps.checkExistingConflicts(email);
    if (conflict) {
      return { status: 409, body: { error: conflict } };
    }
  } catch (error) {
    console.error(
      "[auth/register/company] database precheck failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "DATABASE_UNAVAILABLE" } };
  }

  let authResult: Awaited<ReturnType<typeof deps.signUpWithSupabase>>;
  try {
    authResult = await deps.signUpWithSupabase(email);
  } catch (error) {
    console.error(
      "[auth/register/company] Supabase signup failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "AUTH_PROVIDER_ERROR" } };
  }

  if (authResult.error) {
    const failure = mapSupabaseAuthError(authResult.error);
    return { status: failure.status as 400 | 409 | 429 | 503, body: { error: failure.code } };
  }
  if (!authResult.user || authResult.user.identities?.length === 0) {
    return { status: 409, body: { error: "EMAIL_TAKEN" } };
  }

  const createdAuthUserId = authResult.user.id;
  let created: TCreated;
  try {
    created = await deps.createCompanyAndAdmin(createdAuthUserId);
  } catch (error) {
    const rolledBack = await rollbackSupabaseSignup(createdAuthUserId, deps);
    if (!rolledBack) {
      return { status: 503, body: { error: "AUTH_CLEANUP_PENDING", cleanupPending: true } };
    }
    const conflict = deps.classifyPersistenceError(error);
    if (conflict) {
      return { status: 409, body: { error: conflict } };
    }
    console.error(
      "[auth/register/company] failed to create company profile:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "ACCOUNT_SETUP_FAILED" } };
  }

  const sessionUser = deps.serializeSessionUser(created);
  if (authResult.session) {
    await deps.setSessionCookie(sessionUser);
  }
  return {
    status: 201,
    body: {
      user: authResult.session ? sessionUser : null,
      email,
      emailConfirmationRequired: !authResult.session,
    },
  };
}

export type EmployeeRegistrationDeps<TCreated> = RollbackDeps & {
  getConfigError: () => ConfigError;
  consumeRateLimit: (email: string) => Promise<boolean>;
  validateInvitePrecheck: () => Promise<"INVALID_CODE" | "EMAIL_TAKEN" | null>;
  signUpWithSupabase: (
    email: string,
  ) => Promise<{
    user: { id: string; identities?: unknown[] } | null;
    session: unknown | null;
    error: { code?: string; status?: number } | null;
  }>;
  registerInvitedEmployee: (authUserId: string) => Promise<TCreated | { error: "INVALID_CODE" | "EMAIL_TAKEN" }>;
  isEmailUniqueError: (error: unknown) => boolean;
  serializeSessionUser: (created: TCreated) => Record<string, unknown>;
  setSessionCookie: (sessionUser: Record<string, unknown>) => Promise<void>;
};

export async function executeEmployeeRegistration<TCreated>(
  email: string,
  deps: EmployeeRegistrationDeps<TCreated>,
): Promise<RegistrationResponse> {
  const configError = deps.getConfigError();
  if (configError) {
    return { status: 503, body: configError };
  }

  try {
    if (!(await deps.consumeRateLimit(email))) {
      return { status: 429, body: { error: "RATE_LIMITED" } };
    }
    const precheckError = await deps.validateInvitePrecheck();
    if (precheckError) {
      return { status: precheckError === "EMAIL_TAKEN" ? 409 : 400, body: { error: precheckError } };
    }
  } catch (error) {
    console.error(
      "[auth/register/employee] database precheck failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "DATABASE_UNAVAILABLE" } };
  }

  let authResult: Awaited<ReturnType<typeof deps.signUpWithSupabase>>;
  try {
    authResult = await deps.signUpWithSupabase(email);
  } catch (error) {
    console.error(
      "[auth/register/employee] Supabase signup failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "AUTH_PROVIDER_ERROR" } };
  }

  if (authResult.error) {
    const failure = mapSupabaseAuthError(authResult.error);
    return { status: failure.status as 400 | 409 | 429 | 503, body: { error: failure.code } };
  }
  if (!authResult.user || authResult.user.identities?.length === 0) {
    return { status: 409, body: { error: "EMAIL_TAKEN" } };
  }

  const createdAuthUserId = authResult.user.id;
  let result: TCreated | { error: "INVALID_CODE" | "EMAIL_TAKEN" };
  try {
    result = await deps.registerInvitedEmployee(createdAuthUserId);
  } catch (error) {
    const rolledBack = await rollbackSupabaseSignup(createdAuthUserId, deps);
    if (!rolledBack) {
      return { status: 503, body: { error: "AUTH_CLEANUP_PENDING", cleanupPending: true } };
    }
    if (deps.isEmailUniqueError(error)) {
      return { status: 409, body: { error: "EMAIL_TAKEN" } };
    }
    console.error(
      "[auth/register/employee] failed to create invited employee profile:",
      error instanceof Error ? error.name : "unknown error",
    );
    return { status: 503, body: { error: "ACCOUNT_SETUP_FAILED" } };
  }

  if (typeof result === "object" && result !== null && "error" in result) {
    const rolledBack = await rollbackSupabaseSignup(createdAuthUserId, deps);
    if (!rolledBack) {
      return { status: 503, body: { error: "AUTH_CLEANUP_PENDING", cleanupPending: true } };
    }
    return {
      status: result.error === "EMAIL_TAKEN" ? 409 : 400,
      body: { error: result.error },
    };
  }

  const sessionUser = deps.serializeSessionUser(result);
  if (authResult.session) {
    await deps.setSessionCookie(sessionUser);
  }
  return {
    status: 201,
    body: {
      user: authResult.session ? sessionUser : null,
      email,
      emailConfirmationRequired: !authResult.session,
    },
  };
}
