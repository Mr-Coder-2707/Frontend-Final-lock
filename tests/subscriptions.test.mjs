import test from "node:test";
import assert from "node:assert/strict";

import {
  SUBSCRIPTION_PLANS,
  getSubscriptionPlan,
} from "../src/lib/subscriptions/plans.ts";

test("subscription plans include the required four tiers", () => {
  assert.deepEqual(
    SUBSCRIPTION_PLANS.map((plan) => plan.id),
    ["free", "pro", "business", "enterprise"],
  );
  assert.equal(getSubscriptionPlan("free").monthlyPriceEgp, 0);
  assert.equal(getSubscriptionPlan("pro").monthlyPriceEgp, 199);
  assert.equal(getSubscriptionPlan("business").monthlyPriceEgp, 499);
  assert.equal(getSubscriptionPlan("enterprise").monthlyPriceEgp, null);
});

test("free plan remains available and enterprise uses contact sales", () => {
  const free = getSubscriptionPlan("free");
  const enterprise = getSubscriptionPlan("enterprise");
  assert.equal(free.id, "free");
  assert.equal(free.availableFeatures.en.includes("Dashboard"), true);
  assert.equal(enterprise.enterprise, true);
});
