import { apiUrl, responseError } from "../src/services/api";

export type Company = {
  company_id: string;
  name: string;
  sector: string;
  tax_registration_number: string;
  employee_count: number;
  facility_numbers: string[];
};

export type UserProfile = {
  user_id: string;
  email: string;
  full_name: string;
  company_id: string;
  role: "admin" | "employee";
  company: Company;
};

export type Employee = {
  user_id: string;
  full_name: string;
  email: string;
  role: "admin" | "employee";
  is_active: number;
  created_at: string;
};

export type Invitation = {
  invitation_id: string;
  expires_at: string;
  max_uses: number;
  uses: number;
  revoked_at: string | null;
  created_at: string;
};

export type CreatedInvitation = Omit<Invitation, "revoked_at" | "created_at"> & {
  code: string;
};

export class AuthApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "AuthApiError";
  }
}

export async function authRequest<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  return apiRequest(accessToken, `auth/${path}`, init);
}

export async function apiRequest<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(apiUrl(path), {
    ...init,
    headers,
    cache: "no-store",
  });
  if (!response.ok) {
    const error = await responseError(response, "Authentication request failed.");
    throw new AuthApiError(error.message, response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function jsonBody(value: unknown): string {
  return JSON.stringify(value);
}
