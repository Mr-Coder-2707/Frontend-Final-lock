import { withSession } from "@/lib/auth/session";
import { SubscriptionService } from "@/lib/subscriptions/service";

const service = new SubscriptionService();

export async function GET() {
  return withSession(async (user) => {
    const snapshot = await service.getSubscription(user.companyId);
    return Response.json(snapshot);
  });
}

export async function POST() {
  return withSession(async () => {
    return Response.json({ error: "BILLING_UNAVAILABLE" }, { status: 503 });
  });
}
