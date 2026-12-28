import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { SESSION_MAX_AGE } from "@/lib/auth/crypto";
import { z } from "zod";
import { cookies } from "next/headers";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { executeCompanyRegistration } from "@/lib/server/auth-registration";
import {
  accountAuthConfigurationError,
  adminAuthConfigurationError,
  createSupabasePkceAuthClient,
  getMissingRegistrationEnvVars,
  removeSupabaseAuthUser,
} from "@/lib/server/supabase-auth";
import { serializeSessionUser } from "@/lib/auth/session";
import { getAuthCallbackUrl } from "@/lib/auth/site-origin";
import { isSameOriginMutation } from "@/lib/auth/csrf";
import { createSupabasePkceStorage } from "@/lib/server/supabase-pkce-storage";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { getAuthModeStatus } from "@/lib/auth/mode";
import { registerLocalCompany } from "@/lib/server/local-auth";

const schema = z.object({
  locale: z.string().optional(),
  company: z.object({
    name: z.string().trim().min(1).max(120),
    industry: z.string().trim().min(1).max(100),
    taxRegistration: z.string().trim().max(100).optional(),
    location: z.string().trim().min(1).max(120),
    size: z.string().trim().min(1).max(80),
    employeeCount: z.number().int().min(1).max(1_000_000),
    facilityNumbers: z.array(z.string().trim().min(1).max(40)).min(1).max(100),
  }),
  admin: z.object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(128),
  }),
});

const registrationFieldTypes: Record<string, string> = {
  company: "object",
  "company.name": "string",
  "company.industry": "string",
  "company.taxRegistration": "string (optional)",
  "company.location": "string",
  "company.size": "string",
  "company.employeeCount": "number (integer)",
  "company.facilityNumbers": "array<string>",
  admin: "object",
  "admin.name": "string",
  "admin.email": "string (email)",
  "admin.password": "string",
};

function readPath(value: unknown, path: PropertyKey[]): { exists: boolean; value: unknown } {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null || !(key in current)) {
      return { exists: false, value: undefined };
    }
    current = (current as Record<PropertyKey, unknown>)[key];
  }
  return { exists: true, value: current };
}

function describeType(value: unknown, exists: boolean): string {
  if (!exists) return "missing";
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

/** Temporary dev-only request diagnostics. Never include submitted values. */
function logInvalidRegistrationRequest(
  jsonParsed: boolean,
  body: unknown,
  issues: z.ZodError["issues"],
): Record<string, unknown> | null {
  if (process.env.NODE_ENV !== "development") return null;

  const fieldSummary = Object.entries(registrationFieldTypes).map(([path, expectedType]) => {
    const parts = path === "admin" || path === "company" ? [] : path.split(".");
    const fieldPath = path === "admin" || path === "company" ? [path] : parts;
    const result = readPath(body, fieldPath);
    const field: Record<string, unknown> = {
      path,
      expectedType,
      receivedType: describeType(result.value, result.exists),
    };
    if (typeof result.value === "string" && path !== "admin.password" && path !== "admin.email") {
      field.stringLength = result.value.length;
    }
    if (path === "company.facilityNumbers" && Array.isArray(result.value)) {
      field.facilityCount = result.value.length;
      field.facilityElementLengths = result.value.map((item) =>
        typeof item === "string" ? item.length : null,
      );
    }
    return field;
  });

  const rejectedFields = issues.map((issue) => {
    const path = issue.path.map(String).join(".");
    const result = readPath(body, issue.path);
    const details: Record<string, unknown> = {
      path: path || "$",
      validationCode: issue.code,
      expectedType: registrationFieldTypes[path] ?? "schema-valid value",
      receivedType: describeType(result.value, result.exists),
    };
    if (typeof result.value === "string" && path !== "admin.password" && path !== "admin.email") {
      details.stringLength = result.value.length;
    }
    if (path === "company.facilityNumbers" && Array.isArray(result.value)) {
      details.facilityCount = result.value.length;
      details.facilityElementLengths = result.value.map((item) =>
        typeof item === "string" ? item.length : null,
      );
    }
    return details;
  });

  const diagnostics = {
    jsonParsed,
    rejectedFields,
    fieldSummary,
  };
  console.warn("[auth/register/company] development validation diagnostics", diagnostics);
  return diagnostics;
}

export async function POST(req: Request) {
  if (!isSameOriginMutation(req)) return Response.json({ error: "FORBIDDEN_ORIGIN" }, { status: 403 });
  let requestBody: unknown = null;
  let jsonParsed = false;
  try {
    requestBody = await req.json();
    jsonParsed = true;
  } catch {
    // Keep malformed or empty request bodies on the same validation path.
  }
  const parsed = schema.safeParse(requestBody);
  if (!parsed.success) {
    const diagnostics = logInvalidRegistrationRequest(jsonParsed, requestBody, parsed.error.issues);
    return Response.json(
      { error: "INVALID_REQUEST", ...(diagnostics ? { diagnostics } : {}) },
      { status: 400 },
    );
  }
  const { company: c, admin: a } = parsed.data;
  const locale = isSupportedLocale(parsed.data.locale) ? parsed.data.locale : "en";
  if (a.password.length < 12) return Response.json({ error: "WEAK_PASSWORD" }, { status: 400 });

  const email = a.email.toLowerCase();
  const authMode = getAuthModeStatus();
  if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
  if (authMode.mode === "local") return registerLocalCompany({ company: c, admin: { ...a, email } });
  const result = await executeCompanyRegistration(email, {
    getConfigError: () => {
      const error = accountAuthConfigurationError() ?? adminAuthConfigurationError();
      return error ? { error, missing: getMissingRegistrationEnvVars() } : null;
    },
    consumeRateLimit: (targetEmail) => {
      const emailHash = createHash("sha256").update(targetEmail).digest("hex");
      return consumeRateLimit(`auth-register-company:${emailHash}`, { limit: 5, windowMs: 60 * 60_000 });
    },
    checkExistingConflicts: async (targetEmail) => {
      const existingUser = await db.user.findUnique({ where: { email: targetEmail } });
      if (existingUser) return "EMAIL_TAKEN";
      const existingCompany = await db.company.findUnique({ where: { name: c.name.trim() } });
      if (existingCompany) return "COMPANY_TAKEN";
      if (c.taxRegistration) {
        const existingTax = await db.company.findUnique({
          where: { taxRegistration: c.taxRegistration.trim().toUpperCase() },
        });
        if (existingTax) return "TAX_REGISTRATION_TAKEN";
      }
      return null;
    },
    signUpWithSupabase: async (targetEmail) => {
      const storage = createSupabasePkceStorage(await cookies());
      const { data, error } = await createSupabasePkceAuthClient(storage).auth.signUp({
        email: targetEmail,
        password: a.password,
        options: {
          data: { full_name: a.name.trim() },
          emailRedirectTo: getAuthCallbackUrl(locale, "signup"),
        },
      });
      return { user: data.user, session: data.session, error };
    },
    createCompanyAndAdmin: (authUserId) =>
      createCompanyAndAdmin({
        company: c,
        adminName: a.name.trim(),
        email,
        authUserId,
      }),
    classifyPersistenceError: (error) => {
      if (isUniqueConstraintError(error, "name")) return "COMPANY_TAKEN";
      if (isUniqueConstraintError(error, "email")) return "EMAIL_TAKEN";
      if (isUniqueConstraintError(error, "taxRegistration")) return "TAX_REGISTRATION_TAKEN";
      return null;
    },
    removeSupabaseAuthUser,
    serializeSessionUser: (created) => serializeSessionUser({ ...created.user, company: created.company }),
    setSessionCookie: async (sessionUser) => {
      await setSessionCookie(
        sessionUser as { id: string; companyId: string; role: string },
        SESSION_MAX_AGE,
      );
    },
  });

  return Response.json(result.body, { status: result.status });
}

async function createCompanyAndAdmin({
  company: c,
  adminName,
  email,
  authUserId,
}: {
  company: z.infer<typeof schema>["company"];
  adminName: string;
  email: string;
  authUserId: string;
}) {
  return db.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: c.name.trim(),
        industry: c.industry,
        location: c.location,
        size: c.size,
        taxRegistration: c.taxRegistration?.trim().toUpperCase() || null,
        employeeCount: c.employeeCount,
        facilityNumbers: JSON.stringify([...new Set(c.facilityNumbers)]),
      },
    });
    const user = await tx.user.create({
      data: {
        companyId: company.id,
        authUserId,
        name: adminName,
        email,
        passwordHash: null,
        role: "COMPANY_ADMIN",
        department: "Administration",
        status: "PENDING",
      },
    });
    return { company, user };
  });
}

function isUniqueConstraintError(error: unknown, field: string): boolean {
  if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "P2002") return false;
  if (!("meta" in error) || typeof error.meta !== "object" || error.meta === null || !("target" in error.meta)) {
    return false;
  }
  const target = error.meta.target;
  return Array.isArray(target)
    ? target.includes(field)
    : typeof target === "string" && target.includes(field);
}
