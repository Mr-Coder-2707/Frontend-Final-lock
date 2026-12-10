import { ApiError, clearDevAuth, getDevAuth, requestAt, setDevAuth } from "./client";
import type {
  LoginRequest,
  RegistrationResult,
  RegisterCompanyRequest,
  RegisterEmployeeRequest,
  SessionUser,
} from "./types";

function productionAuthRequest<T>(
  path: string,
  method: "GET" | "POST",
  body?: unknown,
): Promise<T> {
  if (typeof window === "undefined") {
    return Promise.reject(new ApiError(0, "AUTH_SERVICE_UNAVAILABLE"));
  }
  clearDevAuth();
  return requestAt<T>(window.location.origin, path, { method, body });
}

function roleForDev(role: "admin" | "employee"): SessionUser["role"] {
  return role === "admin" ? "COMPANY_ADMIN" : "ANALYST";
}

function syntheticUser(userId: string, companyId: string, role: "admin" | "employee"): SessionUser {
  const now = new Date(0).toISOString();
  return {
    id: userId,
    name: userId,
    email: userId,
    role: roleForDev(role),
    department: role === "admin" ? "Administration" : "Carbon Accounting",
    status: "ACTIVE",
    preferences: {},
    companyId,
    company: {
      id: companyId,
      name: companyId,
      industry: "",
      location: "",
      size: "",
      taxRegistration: "",
      employeeCount: 0,
      facilityNumbers: [],
      createdAt: now,
    },
  };
}

export const authApi = {
  me: async () => {
    if (process.env.NODE_ENV === "production") {
      return productionAuthRequest<SessionUser>("/api/auth/me", "GET");
    }
    const auth = getDevAuth();
    if (!auth) throw new ApiError(401, "UNAUTHORIZED", "UNAUTHORIZED");
    return syntheticUser(auth.userId, auth.companyId, auth.role);
  },
  login: async (body: LoginRequest) => {
    if (process.env.NODE_ENV === "production") {
      return productionAuthRequest<SessionUser>("/api/auth/login", "POST", {
        email: body.email.trim(),
        password: body.password,
        remember: body.remember,
      });
    }
    const userId = body.email.trim();
    const companyId = body.password.trim();
    if (!userId || !companyId) throw new ApiError(400, "INVALID_REQUEST", "INVALID_REQUEST");
    const role = body.role ?? "employee";
    setDevAuth({ userId, companyId, role });
    return syntheticUser(userId, companyId, role);
  },
  logout: async () => {
    if (process.env.NODE_ENV === "production") {
      try {
        return await productionAuthRequest<{ ok: true }>("/api/auth/logout", "POST");
      } finally {
        clearDevAuth();
      }
    }
    clearDevAuth();
    return { ok: true as const };
  },
  registerCompany: async (body: RegisterCompanyRequest) => {
    if (process.env.NODE_ENV === "production") {
      return productionAuthRequest<RegistrationResult>("/api/auth/register/company", "POST", body);
    }
    throw new ApiError(501, "NOT_IMPLEMENTED", "NOT_IMPLEMENTED");
  },
  registerEmployee: async (body: RegisterEmployeeRequest) => {
    if (process.env.NODE_ENV === "production") {
      return productionAuthRequest<RegistrationResult>("/api/auth/register/employee", "POST", body);
    }
    throw new ApiError(501, "NOT_IMPLEMENTED", "NOT_IMPLEMENTED");
  },
};
