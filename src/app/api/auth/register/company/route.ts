import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { SESSION_MAX_AGE } from "@/lib/auth/crypto";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { executeCompanyRegistration } from "@/lib/server/auth-registration";
import {
  accountAuthConfigurationError,
  adminAuthConfigurationError,
  createSupabaseAuthClient,
  getMissingRegistrationEnvVars,
  removeSupabaseAuthUser,
} from "@/lib/server/supabase-auth";
import { serializeSessionUser } from "@/lib/auth/session";

const schema = z.object({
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

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { company: c, admin: a } = parsed.data;
  if (a.password.length < 12) return Response.json({ error: "WEAK_PASSWORD" }, { status: 400 });

  const email = a.email.toLowerCase();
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
      const { data, error } = await createSupabaseAuthClient().auth.signUp({
        email: targetEmail,
        password: a.password,
        options: {
          data: { full_name: a.name.trim() },
          emailRedirectTo: process.env.NEXT_PUBLIC_SITE_URL?.trim(),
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
        status: "ACTIVE",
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
