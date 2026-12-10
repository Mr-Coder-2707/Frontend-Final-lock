import { db } from "@/lib/db";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ ok: true, status: "healthy" });
  } catch (error) {
    console.error("[health] database check failed", error);
    return Response.json({ ok: false, status: "unavailable" }, { status: 503 });
  }
}
