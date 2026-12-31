import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_SITE_URL = "";
process.env.VERCEL_PROJECT_PRODUCTION_URL = "www.carbona.me";
process.env.VERCEL_URL = "frontend-preview.vercel.app";

const { SITE_URL } = await import("../src/lib/site.ts");

test("normalizes the official production host to CARBONA's apex canonical domain", () => {
  assert.equal(SITE_URL, "https://carbona.me");
});
