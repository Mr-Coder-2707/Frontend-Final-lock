import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";

/** A downscaled, square profile photo encoded as an image data URL. */
const AVATAR_DATA_URL = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
/** ~500 KB of base64 — comfortably above a 256×256 JPEG (~10–40 KB). */
const MAX_AVATAR_CHARS = 500_000;

export async function PATCH(req: Request) {
  return withSession(async (user) => {
    const body = (await req.json().catch(() => null)) as
      | { name?: unknown; avatar?: unknown }
      | null;
    if (!body) return Response.json({ error: "MISSING_FIELDS" }, { status: 400 });

    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    const hasAvatar = Object.prototype.hasOwnProperty.call(body, "avatar");
    const avatar = typeof body.avatar === "string" ? body.avatar.trim() : undefined;

    if (!name && !hasAvatar) return Response.json({ error: "MISSING_FIELDS" }, { status: 400 });
    if (name !== undefined && name.length <= 1) {
      return Response.json({ error: "INVALID_NAME" }, { status: 400 });
    }
    if (hasAvatar) {
      if (avatar === undefined) return Response.json({ error: "INVALID_AVATAR" }, { status: 400 });
      const valid = avatar === "" || (avatar.length <= MAX_AVATAR_CHARS && AVATAR_DATA_URL.test(avatar));
      if (!valid) return Response.json({ error: "INVALID_AVATAR" }, { status: 400 });
    }

    const preferences: Record<string, unknown> = { ...user.preferences };
    if (hasAvatar) {
      if (avatar) preferences.avatar = avatar;
      else delete preferences.avatar;
    }

    const updated = await db.user.update({
      where: { id: user.id },
      data: {
        ...(name ? { name } : {}),
        ...(hasAvatar ? { preferences: JSON.stringify(preferences) } : {}),
      },
      include: { company: true },
    });

    return Response.json({
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      department: updated.department,
      status: updated.status,
      preferences: safeParse(updated.preferences),
      companyId: updated.companyId,
      company: {
        id: updated.company.id,
        name: updated.company.name,
        industry: updated.company.industry,
        location: updated.company.location,
        size: updated.company.size,
        taxRegistration: updated.company.taxRegistration,
        employeeCount: updated.company.employeeCount,
        facilityNumbers: JSON.parse(updated.company.facilityNumbers) as string[],
        createdAt: updated.company.createdAt.toISOString(),
      },
    });
  });
}

function safeParse(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json || "{}");
  } catch {
    return {};
  }
}
