import type { BillingInterval, SubscriptionPlanId } from "./plans";
import { MockPaymentProvider, type PaymentProvider } from "./provider";
import { SubscriptionRepository } from "./repository";

export class SubscriptionService {
  constructor(
    private readonly repository = new SubscriptionRepository(),
    private readonly paymentProvider: PaymentProvider = new MockPaymentProvider(),
  ) {}

  getSubscription(companyId: string) {
    return this.repository.getSnapshot(companyId);
  }

  async activateDemo(
    companyId: string,
    planId: SubscriptionPlanId,
    interval: BillingInterval,
  ) {
    await this.paymentProvider.confirmDemoCheckout(planId, interval);
    await this.repository.activate(companyId, planId, interval);
    return this.repository.getSnapshot(companyId);
  }

  async cancelDemo(companyId: string) {
    await this.repository.cancel(companyId);
    return this.repository.getSnapshot(companyId);
  }
}
