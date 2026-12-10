import type { BillingInterval, SubscriptionPlanId } from "./plans";

export type SubscriptionStatus = "ACTIVE" | "CANCELED";

export type SubscriptionState = {
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  interval: BillingInterval;
  startDate: string;
  renewalDate: string | null;
  canceledAt: string | null;
};

export type SubscriptionHistoryEntry = {
  id: string;
  action: "ACTIVATED" | "CANCELED" | "DOWNGRADED";
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  interval: BillingInterval;
  provider: "mock";
  createdAt: string;
};

export type SubscriptionSnapshot = {
  subscription: SubscriptionState;
  history: SubscriptionHistoryEntry[];
};
