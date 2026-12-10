import { getSessionUser } from "@/lib/auth/session";

const authUnavailableInProduction = process.env.NODE_ENV === "production";

export async function GET() {
  if (authUnavailableInProduction) {
    return Response.json({ error: "AUTH_UNAVAILABLE" }, { status: 503 });
  }
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return Response.json(user);
}
