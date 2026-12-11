import { getSessionUser } from "@/lib/auth/session";

function isDatabaseError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const name = error instanceof Error ? error.name : "";
  if (name.startsWith("PrismaClient")) return true;
  return "code" in error && typeof error.code === "string" && error.code.startsWith("P");
}

export async function GET() {
  try {
    const user = await getSessionUser({ renew: true });
    if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
    return Response.json(user);
  } catch (error) {
    console.error(
      "[auth/me] session lookup failed:",
      error instanceof Error ? error.name : "unknown error",
    );
    if (isDatabaseError(error)) {
      return Response.json({ error: "DATABASE_UNAVAILABLE" }, { status: 503 });
    }
    return Response.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}
