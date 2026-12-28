import { ApiError, clearDevAuth, requestAt } from "./client";
import type {
  LoginRequest,
  RegistrationResult,
  RegisterCompanyRequest,
  RegisterEmployeeRequest,
  SessionUser,
} from "./types";

function authRequest<T>(
  path: string,
  method: "GET" | "POST",
  body?: unknown,
): Promise<T> {
  if (typeof window === "undefined") {
    return Promise.reject(new ApiError(0, "AUTH_SERVICE_UNAVAILABLE"));
  }
  clearDevAuth();
  return requestAt<T>("", path, { method, body });
}

export const authApi = {
  me: async () => authRequest<SessionUser>("/api/auth/me", "GET"),
  login: async (body: LoginRequest) =>
    authRequest<SessionUser>("/api/auth/login", "POST", {
      email: body.email.trim(),
      password: body.password,
      remember: body.remember,
    }),
  logout: async () => {
    try {
      return await authRequest<{ ok: true }>("/api/auth/logout", "POST");
    } finally {
      clearDevAuth();
    }
  },
  registerCompany: async (body: RegisterCompanyRequest) =>
    authRequest<RegistrationResult>("/api/auth/register/company", "POST", body),
  registerEmployee: async (body: RegisterEmployeeRequest) =>
    authRequest<RegistrationResult>("/api/auth/register/employee", "POST", body),
  requestPasswordReset: async (body: { email: string; locale: "en" | "ar" }) =>
    authRequest<{ ok: true }>("/api/auth/password/request", "POST", body),
  updatePassword: async (password: string) =>
    authRequest<{ ok: true }>("/api/auth/password/update", "POST", { password }),
};
