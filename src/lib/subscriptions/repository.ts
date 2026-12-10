import { db } from "@/lib/db";
import type { BillingInterval, SubscriptionPlanId } from "./plans";
import type { SubscriptionHistoryEntry, SubscriptionSnapshot, SubscriptionStatus } from "./types";

function toState(subscription: {
  planId: string;
  status: string;
  interval: string;
  startDate: Date;
  renewalDate: Date | null;
  canceledAt: Date | null;
}) {
  return {
    planId: subscription.planId as SubscriptionPlanId,
    status: subscription.status as SubscriptionStatus,
    interval: subscription.interval as BillingInterval,
    startDate: subscription.startDate.toISOString(),
    renewalDate: subscription.renewalDate?.toISOString() ?? null,
    canceledAt: subscription.canceledAt?.toISOString() ?? null,
  };
}

export class SubscriptionRepository {
  async getSnapshot(companyId: string): Promise<SubscriptionSnapshot> {
    let subscription = await db.subscription.findUnique({ where: { companyId } });
    if (!subscription) {
      subscription = await db.subscription.create({
        data: {
          companyId,
          planId: "free",
          status: "ACTIVE",
          interval: "monthly",
        },
      });
      await db.subscriptionEvent.create({
        data: {
          companyId,
          action: "ACTIVATED",
          planId: "free",
          status: "ACTIVE",
          interval: "monthly",
          provider: "mock",
        },
      });
    }

    const history = await db.subscriptionEvent.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return {
      subscription: toState(subscription),
      history: history.map((entry): SubscriptionHistoryEntry => ({
        id: entry.id,
        action: entry.action as SubscriptionHistoryEntry["action"],
        planId: entry.planId as SubscriptionPlanId,
        status: entry.status as SubscriptionStatus,
        interval: entry.interval as BillingInterval,
        provider: "mock",
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }

  async activate(
    companyId: string,
    planId: SubscriptionPlanId,
    interval: BillingInterval,
  ) {
    if (planId === "free" || planId === "enterprise") throw new Error("INVALID_PLAN");
    const now = new Date();
    const renewalDate = new Date(now);
    renewalDate.setMonth(renewalDate.getMonth() + (interval === "yearly" ? 12 : 1));

    const subscription = await db.subscription.upsert({
      where: { companyId },
      create: {
        companyId,
        planId,
        status: "ACTIVE",
        interval,
        startDate: now,
        renewalDate,
      },
      update: {
        planId,
        status: "ACTIVE",
        interval,
        startDate: now,
        renewalDate,
        canceledAt: null,
      },
    });

    await db.subscriptionEvent.create({
      data: {
        companyId,
        action: "ACTIVATED",
        planId,
        status: "ACTIVE",
        interval,
        provider: "mock",
      },
    });
    return subscription;
  }

  async cancel(companyId: string) {
    const now = new Date();
    const subscription = await db.subscription.upsert({
      where: { companyId },
      create: {
        companyId,
        planId: "free",
        status: "ACTIVE",
        interval: "monthly",
      },
      update: {
        planId: "free",
        status: "ACTIVE",
        interval: "monthly",
        startDate: now,
        renewalDate: null,
        canceledAt: null,
      },
    });
    await db.subscriptionEvent.create({
      data: {
        companyId,
        action: "CANCELED",
        planId: "free",
        status: "ACTIVE",
        interval: "monthly",
        provider: "mock",
      },
    });
    return subscription;
  }
}
