export type AuthMode = "local" | "supabase";
export type AuthModeStatus =
  | { mode: AuthMode; error: null }
  | { mode: null; error: "AUTH_MODE_UNSUPPORTED" | "LOCAL_DATABASE_URL_REQUIRED" };

export class AuthModeConfigurationError extends Error {
  readonly code: "AUTH_MODE_UNSUPPORTED" | "LOCAL_DATABASE_URL_REQUIRED";
  constructor(code: "AUTH_MODE_UNSUPPORTED" | "LOCAL_DATABASE_URL_REQUIRED") {
    super(code === "AUTH_MODE_UNSUPPORTED" ? "AUTH_MODE must be either 'local' or 'supabase'." : "LOCAL_DATABASE_URL is required when AUTH_MODE=local.");
    this.code = code;
  }
}

/** Supabase remains the default unless local mode is explicitly selected. */
export function getAuthModeStatus(): AuthModeStatus {
  const configured = process.env.AUTH_MODE?.trim() || "supabase";
  if (configured === "local") {
    return process.env.LOCAL_DATABASE_URL?.trim()
      ? { mode: "local", error: null }
      : { mode: null, error: "LOCAL_DATABASE_URL_REQUIRED" };
  }
  if (configured === "supabase") return { mode: "supabase", error: null };
  return { mode: null, error: "AUTH_MODE_UNSUPPORTED" };
}

export function requireAuthMode(): AuthMode {
  const status = getAuthModeStatus();
  if (!status.mode) throw new AuthModeConfigurationError(status.error);
  return status.mode;
}
