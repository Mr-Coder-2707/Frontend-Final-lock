import { withSession } from "@/lib/auth/session";

export async function POST() {
  return withSession(async () => {
    return Response.json({ error: "BILLING_UNAVAILABLE" }, { status: 503 });
  });
}
