import type { Role } from "@/lib/api/types";

/**
 * Operational write access (importing records, generating or deleting reports,
 * marking company-wide notifications read) is granted to COMPANY_ADMIN,
 * MANAGER, and ANALYST; VIEWER is read-only.
 */
export function canMutateOperationalData(role: Role): boolean {
  return role === "COMPANY_ADMIN" || role === "MANAGER" || role === "ANALYST";
}

/**
 * AI Assistant access matches ROLE_MATRIX: COMPANY_ADMIN, MANAGER, and ANALYST
 * are allowed; VIEWER is excluded.
 */
export function canUseAiAssistant(role: Role): boolean {
  return role === "COMPANY_ADMIN" || role === "MANAGER" || role === "ANALYST";
}

export function forbidden() {
  return Response.json({ error: "FORBIDDEN" }, { status: 403 });
}
