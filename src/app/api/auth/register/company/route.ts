import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword, signToken, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth/crypto";
import { z } from "zod";
import { consumeRateLimit } from "@/lib/server/rate-limit";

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

const authUnavailableInProduction = process.env.NODE_ENV === "production";

export async function POST(req: Request) {
  if (authUnavailableInProduction) {
    return Response.json({ error: "AUTH_UNAVAILABLE" }, { status: 503 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const { company: c, admin: a } = parsed.data;
  if (a.password.length < 12) return Response.json({ error: "WEAK_PASSWORD" }, { status: 400 });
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

  const { company, user } = await db.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: c.name.trim(),
        industry: c.industry,
        location: c.location,
        size: c.size,
        taxRegistration: c.taxRegistration?.trim().toUpperCase() || "",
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

  const token = signToken({ sub: user.id, companyId: user.companyId, role: user.role }, SESSION_MAX_AGE);
  const store = await (await import("next/headers")).cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });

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
