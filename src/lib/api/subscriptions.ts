import { get } from "./client";
import type { SubscriptionSnapshot } from "@/lib/subscriptions/types";

export const subscriptionsApi = {
  get: () => get<SubscriptionSnapshot>("/api/subscriptions"),
};
