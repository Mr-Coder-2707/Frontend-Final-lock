import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { SESSION_COOKIE } from "./crypto";
import { resolveSession } from "./resolve-session";
import { setSessionCookie } from "./session-cookie";
import { createHash } from "node:crypto";
import { localDb } from "@/lib/db";
import { requireAuthMode } from "@/lib/auth/mode";
import { sessionCookieOptions } from "./session-cookie";
import { createWithSession } from "./with-session";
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

  let facilityNumbers: string[] = [];
  try {
    const parsed = JSON.parse(user.company.facilityNumbers || "[]");
    if (Array.isArray(parsed)) {
      facilityNumbers = parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    facilityNumbers = [];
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
      facilityNumbers,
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
export async function getSessionUser(options?: { renew?: boolean }): Promise<SessionUser | null> {
  if (requireAuthMode() === "local") return getLocalSessionUser(options);
  return resolveSession(
    {
      getCookieToken: async () => {
        const store = await cookies();
        return store.get(SESSION_COOKIE)?.value;
      },
      findUserById: (id) =>
        db.user.findUnique({
          where: { id },
          include: { company: true },
        }),
      serializeUser: serializeSessionUser,
      setSessionCookie,
    },
    options,
  );
}

async function getLocalSessionUser(options?: { renew?: boolean }): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 128) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const session = await localDb.localSession.findUnique({ where: { tokenHash }, include: { user: { include: { company: true } } } });
  if (!session) return null;
  const now = new Date();
  if (session.expiresAt <= now || session.absoluteExpiresAt <= now || session.user.status !== "ACTIVE") {
    await localDb.localSession.deleteMany({ where: { tokenHash } });
    return null;
  }
  if (options?.renew && session.expiresAt.getTime() - now.getTime() <= (session.maxAge * 1000) / 2) {
    const nextExpiration = new Date(Math.min(now.getTime() + session.maxAge * 1000, session.absoluteExpiresAt.getTime()));
    if (nextExpiration > session.expiresAt) {
      await localDb.localSession.update({ where: { tokenHash }, data: { expiresAt: nextExpiration } });
      store.set(SESSION_COOKIE, token, sessionCookieOptions(Math.ceil((nextExpiration.getTime() - now.getTime()) / 1000)));
    }
  }
  return serializeSessionUser(session.user);
}

export function unauthorized() {
  return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
}

/** Wraps an API handler with session authentication. */
export const withSession = createWithSession(getSessionUser);
