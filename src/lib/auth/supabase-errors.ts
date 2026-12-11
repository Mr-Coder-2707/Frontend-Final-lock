type SupabaseAuthError = {
  code?: string;
  status?: number;
};

export function mapSupabaseAuthError(error: SupabaseAuthError): { status: number; code: string } {
  switch (error.code?.toLowerCase()) {
    case "user_already_exists":
    case "email_exists":
      return { status: 409, code: "EMAIL_TAKEN" };
    case "weak_password":
      return { status: 400, code: "WEAK_PASSWORD" };
    case "email_not_confirmed":
      return { status: 403, code: "EMAIL_NOT_CONFIRMED" };
    case "user_banned":
      return { status: 403, code: "ACCOUNT_INACTIVE" };
    case "invalid_credentials":
      return { status: 401, code: "INVALID_CREDENTIALS" };
    case "over_request_rate_limit":
      return { status: 429, code: "RATE_LIMITED" };
    default:
      return { status: error.status === 429 ? 429 : 503, code: error.status === 429 ? "RATE_LIMITED" : "AUTH_PROVIDER_ERROR" };
  }
}
