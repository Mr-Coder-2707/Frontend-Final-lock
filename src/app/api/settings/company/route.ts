import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { z } from "zod";

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  industry: z.string().trim().min(1).max(100).optional(),
  location: z.string().trim().min(1).max(120).optional(),
  size: z.string().trim().min(1).max(80).optional(),
  taxRegistration: z.string().trim().min(1).max(100).optional(),
  employeeCount: z.number().int().min(1).max(1_000_000).optional(),
  facilityNumbers: z.array(z.string().trim().min(1).max(40)).min(1).max(100).optional(),
}).refine((value) => Object.values(value).some((entry) => entry !== undefined));

export async function GET() {
  return withSession(async (user) => {
    const company = await db.company.findUnique({ where: { id: user.companyId } });
    if (!company) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    return Response.json({
      id: company.id,
      name: company.name,
      industry: company.industry,
      location: company.location,
      size: company.size,
      taxRegistration: company.taxRegistration,
      employeeCount: company.employeeCount,
      facilityNumbers: JSON.parse(company.facilityNumbers) as string[],
      createdAt: company.createdAt.toISOString(),
    });
  });
}

export async function PATCH(req: Request) {
  return withSession(async (user) => {
    if (user.role !== "COMPANY_ADMIN") {
      return Response.json({ error: "FORBIDDEN" }, { status: 403 });
    }
    const parsed = updateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });

    const { facilityNumbers, ...fields } = parsed.data;
    const taxRegistration = fields.taxRegistration?.toUpperCase();
    const facilities = facilityNumbers ? [...new Set(facilityNumbers)] : undefined;
    if (facilityNumbers && facilities?.length !== facilityNumbers.length) {
      return Response.json({ error: "DUPLICATE_FACILITY_NUMBER" }, { status: 400 });
    }

    if (taxRegistration) {
      const existing = await db.company.findFirst({
        where: { taxRegistration, id: { not: user.companyId } },
      });
      if (existing) return Response.json({ error: "TAX_REGISTRATION_TAKEN" }, { status: 409 });
    }
    try {
      const company = await db.company.update({
        where: { id: user.companyId },
        data: {
          ...fields,
          ...(taxRegistration ? { taxRegistration } : {}),
          ...(facilities ? { facilityNumbers: JSON.stringify(facilities) } : {}),
        },
      });
      return Response.json({
        id: company.id,
        name: company.name,
        industry: company.industry,
        location: company.location,
        size: company.size,
        taxRegistration: company.taxRegistration,
        employeeCount: company.employeeCount,
        facilityNumbers: facilities ?? JSON.parse(company.facilityNumbers) as string[],
        createdAt: company.createdAt.toISOString(),
      });
    } catch (error) {
      if (isUniqueConstraintError(error, "taxRegistration")) {
        return Response.json({ error: "TAX_REGISTRATION_TAKEN" }, { status: 409 });
      }
      if (isUniqueConstraintError(error, "name")) {
        return Response.json({ error: "COMPANY_TAKEN" }, { status: 409 });
      }
      throw error;
    }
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
