import type { BillingInterval, SubscriptionPlanId } from "./plans";

export type DemoPaymentResult = {
  provider: "mock";
  providerReference: string;
  success: true;
};

export interface PaymentProvider {
  confirmDemoCheckout(planId: SubscriptionPlanId, interval: BillingInterval): Promise<DemoPaymentResult>;
}

export class MockPaymentProvider implements PaymentProvider {
  async confirmDemoCheckout(
    planId: SubscriptionPlanId,
    interval: BillingInterval,
  ): Promise<DemoPaymentResult> {
    if (planId === "free" || planId === "enterprise") {
      throw new Error("This plan does not use demo checkout.");
    }
    return {
      provider: "mock",
      providerReference: `DEMO-${planId.toUpperCase()}-${Date.now()}`,
      success: true,
    };
  }
}
