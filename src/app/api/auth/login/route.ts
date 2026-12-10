import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyPassword, signToken, SESSION_COOKIE, SESSION_MAX_AGE, SESSION_MAX_AGE_REMEMBER } from "@/lib/auth/crypto";
import { consumeRateLimit } from "@/lib/server/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
  remember: z.boolean().optional(),
});

const authUnavailableInProduction = process.env.NODE_ENV === "production";

export async function POST(req: Request) {
  if (authUnavailableInProduction) {
    return Response.json({ error: "AUTH_UNAVAILABLE" }, { status: 503 });
  }
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const body = parsed.data;
  const email = body.email.toLowerCase();
  const emailHash = createHash("sha256").update(email).digest("hex");
  if (!(await consumeRateLimit(`auth-login:${emailHash}`, { limit: 10, windowMs: 15 * 60_000 }))) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
  }

  const user = await db.user.findUnique({
    where: { email },
    include: { company: true },
  });
  if (!user || !verifyPassword(body.password, user.passwordHash)) {
    return Response.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  }
  if (user.status === "INACTIVE") {
    return Response.json({ error: "ACCOUNT_INACTIVE" }, { status: 403 });
  }

  const maxAge = body.remember ? SESSION_MAX_AGE_REMEMBER : SESSION_MAX_AGE;
  const token = signToken({ sub: user.id, companyId: user.companyId, role: user.role }, maxAge);
  const store = await (await import("next/headers")).cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge,
    secure: process.env.NODE_ENV === "production",
  });

  return Response.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    status: user.status,
    preferences: safeParse(user.preferences),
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
  });
}

function safeParse(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json || "{}");
  } catch {
    return {};
  }
}
