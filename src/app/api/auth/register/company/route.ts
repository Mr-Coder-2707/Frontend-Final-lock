import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword, SESSION_MAX_AGE } from "@/lib/auth/crypto";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { mapSupabaseAuthError } from "@/lib/auth/supabase-errors";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import {
  accountAuthConfigurationError,
  createSupabaseAuthClient,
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
  if (process.env.NODE_ENV === "production") {
    const configurationError = accountAuthConfigurationError();
    if (configurationError) return Response.json({ error: configurationError }, { status: 503 });
  }

  const email = a.email.toLowerCase();
  const emailHash = createHash("sha256").update(email).digest("hex");
  if (!(await consumeRateLimit(`auth-register-company:${emailHash}`, { limit: 5, windowMs: 60 * 60_000 }))) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  }
  const existingUser = await db.user.findUnique({ where: { email } });
  if (existingUser) return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });

  const existingCompany = await db.company.findUnique({ where: { name: c.name.trim() } });
  if (existingCompany) {
    return Response.json({ error: "COMPANY_TAKEN" }, { status: 409 });
  }
  if (c.taxRegistration) {
    const existingTax = await db.company.findUnique({ where: { taxRegistration: c.taxRegistration.trim().toUpperCase() } });
    if (existingTax) return Response.json({ error: "TAX_REGISTRATION_TAKEN" }, { status: 409 });
  }

  if (process.env.NODE_ENV === "production") {
    const supabase = createSupabaseAuthClient();
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password: a.password,
      options: {
        data: { full_name: a.name.trim() },
        emailRedirectTo: process.env.NEXT_PUBLIC_SITE_URL?.trim(),
      },
    });
    if (authError) {
      const failure = mapSupabaseAuthError(authError);
      return Response.json({ error: failure.code }, { status: failure.status });
    }
    if (!authData.user || authData.user.identities?.length === 0) {
      return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
    }

    let created: Awaited<ReturnType<typeof createCompanyAndAdmin>>;
    try {
      created = await createCompanyAndAdmin({
        company: c,
        adminName: a.name.trim(),
        email,
        authUserId: authData.user.id,
      });
    } catch (error) {
      try {
        await removeSupabaseAuthUser(authData.user.id);
      } catch (cleanupError) {
        console.error("[auth] failed to roll back Supabase signup:", cleanupError);
      }
      if (isUniqueConstraintError(error, "name")) {
        return Response.json({ error: "COMPANY_TAKEN" }, { status: 409 });
      }
      if (isUniqueConstraintError(error, "email")) {
        return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
      }
      if (isUniqueConstraintError(error, "taxRegistration")) {
        return Response.json({ error: "TAX_REGISTRATION_TAKEN" }, { status: 409 });
      }
      console.error("[auth] failed to create company profile:", error);
      return Response.json({ error: "ACCOUNT_SETUP_FAILED" }, { status: 503 });
    }

    const sessionUser = serializeSessionUser({ ...created.user, company: created.company });
    if (authData.session) await setSessionCookie(sessionUser, SESSION_MAX_AGE);
    return Response.json({
      user: authData.session ? sessionUser : null,
      email,
      emailConfirmationRequired: !authData.session,
    }, { status: 201 });
  }

  const { company, user } = await db.$transaction(async (tx) => {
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
        name: a.name.trim(),
        email,
        passwordHash: hashPassword(a.password),
        role: "COMPANY_ADMIN",
        department: "Administration",
        status: "ACTIVE",
      },
    });
    return { company, user };
  });

  await setSessionCookie(user);

  return Response.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    status: user.status,
    preferences: {},
    companyId: user.companyId,
    company: {
      id: company.id,
      name: company.name,
      industry: company.industry,
      location: company.location,
      size: company.size,
      taxRegistration: company.taxRegistration,
      employeeCount: company.employeeCount,
      facilityNumbers: JSON.parse(company.facilityNumbers) as string[],
      createdAt: company.createdAt.toISOString(),
    },
  });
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
