import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE, verifyToken } from "./crypto";
import type { SessionUser } from "@/lib/api/types";

type UserWithCompany = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  status: string;
  preferences: string;
  companyId: string;
  company: {
    id: string;
    name: string;
    industry: string;
    location: string;
    size: string;
    taxRegistration: string | null;
    employeeCount: number;
    facilityNumbers: string;
    createdAt: Date;
  };
};

export function serializeSessionUser(user: UserWithCompany): SessionUser {
  let preferences: Record<string, unknown> = {};
  try {
    preferences = JSON.parse(user.preferences || "{}");
  } catch {
    preferences = {};
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: sessionRole(user.role),
    department: user.department,
    status: sessionStatus(user.status),
    preferences,
    companyId: user.companyId,
    company: {
      id: user.company.id,
      name: user.company.name,
      industry: user.company.industry,
      location: user.company.location,
      size: user.company.size,
      taxRegistration: user.company.taxRegistration,
      employeeCount: user.company.employeeCount,
      facilityNumbers: JSON.parse(user.company.facilityNumbers) as string[],
      createdAt: user.company.createdAt.toISOString(),
    },
  };
}

function sessionRole(value: string): SessionUser["role"] {
  switch (value) {
    case "COMPANY_ADMIN":
    case "MANAGER":
    case "ANALYST":
    case "VIEWER":
      return value;
    default:
      throw new Error(`Unknown user role in account record: ${value}`);
  }
}

function sessionStatus(value: string): SessionUser["status"] {
  switch (value) {
    case "ACTIVE":
    case "PENDING":
    case "INACTIVE":
      return value;
    default:
      throw new Error(`Unknown user status in account record: ${value}`);
  }
}

/** Reads the session cookie and loads the full user + company context. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;

  const user = await db.user.findUnique({
    where: { id: payload.sub },
    include: { company: true },
  });
  if (!user || user.status === "INACTIVE") return null;
  return serializeSessionUser(user);
}

export function unauthorized() {
  return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
}

/** Wraps an API handler with session authentication. */
export async function withSession(
  handler: (user: SessionUser) => Promise<Response>,
): Promise<Response> {
  const user = await getSessionUser();
  if (!user) return unauthorized();
  try {
    return await handler(user);
  } catch (error) {
    console.error("[api] handler error:", error);
    return Response.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
