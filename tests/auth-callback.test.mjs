import test from "node:test";
import assert from "node:assert/strict";

const { processAuthCallback } = await import("../src/lib/server/auth-callback.ts");
const { getAuthCallbackUrl, resolveAuthSiteOrigin } = await import("../src/lib/auth/site-origin.ts");
const { isSameOriginMutation } = await import("../src/lib/auth/csrf.ts");
const { signPasswordRecoveryGrant, verifyPasswordRecoveryGrant } = await import("../src/lib/auth/password-recovery.ts");
const { finishPasswordReset } = await import("../src/lib/server/password-reset.ts");
const { executeCompanyRegistration } = await import("../src/lib/server/auth-registration.ts");

function callbackDeps(overrides = {}) {
  const calls = { session: 0, recovery: 0, profile: 0, verifiedType: null, exchangedCode: null };
  return {
    calls,
    deps: {
      verifyTokenHash: async (_tokenHash, type) => {
        calls.verifiedType = type;
        return { user: { id: "auth-user-1", email_confirmed_at: "2026-12-26T00:00:00Z" }, error: null };
      },
      exchangeCode: async (code) => {
        calls.exchangedCode = code;
        return { user: { id: "auth-user-1", email_confirmed_at: "2026-12-26T00:00:00Z" }, error: null };
      },
      findProfile: async () => {
        calls.profile += 1;
        return { id: "profile-1", companyId: "company-1", role: "COMPANY_ADMIN", status: "ACTIVE" };
      },
      activateCompanyAdmin: async (profile) => ({ ...profile, status: "ACTIVE" }),
      setSession: async () => { calls.session += 1; },
      setRecoveryGrant: async () => { calls.recovery += 1; },
      ...overrides,
    },
  };
}

test("signup confirmation verifies token hash and creates a session only for active profile", async () => {
  const { calls, deps } = callbackDeps();
  const result = await processAuthCallback({ flow: "signup", locale: "ar", tokenHash: "single-use-token" }, deps);
  assert.deepEqual(result, { outcome: "confirmed", locale: "ar" });
  assert.equal(calls.verifiedType, "signup");
  assert.equal(calls.session, 1);
});

test("PKCE confirmation exchanges its authorization code", async () => {
  const { calls, deps } = callbackDeps();
  const result = await processAuthCallback({ flow: "signup", locale: "en", code: "pkce-code" }, deps);
  assert.deepEqual(result, { outcome: "confirmed", locale: "en" });
  assert.equal(calls.exchangedCode, "pkce-code");
  assert.equal(calls.session, 1);
});

test("invalid, expired, replayed, and ambiguous confirmation proofs never create a session", async () => {
  const rejected = callbackDeps({ verifyTokenHash: async () => ({ user: null, error: new Error("expired or used") }) });
  const expired = await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "expired" }, rejected.deps);
  assert.deepEqual(expired, { outcome: "invalid", locale: "en" });
  assert.equal(rejected.calls.session, 0);

  let consumed = false;
  const replayDeps = callbackDeps({
    verifyTokenHash: async () => {
      if (consumed) return { user: null, error: new Error("already used") };
      consumed = true;
      return { user: { id: "auth-user-1", email_confirmed_at: "2026-12-26T00:00:00Z" }, error: null };
    },
  });
  const first = await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "one-time" }, replayDeps.deps);
  const replay = await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "one-time" }, replayDeps.deps);
  assert.equal(first.outcome, "confirmed");
  assert.equal(replay.outcome, "invalid");
  assert.equal(replayDeps.calls.session, 1);

  const ambiguous = await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "x", code: "y" }, callbackDeps().deps);
  assert.equal(ambiguous.outcome, "invalid");
});

test("missing profile, unconfirmed identity, and inactive profile never create a session", async () => {
  const noProfile = callbackDeps({ findProfile: async () => null });
  assert.equal((await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "valid" }, noProfile.deps)).outcome, "invalid");
  assert.equal(noProfile.calls.session, 0);

  const unconfirmed = callbackDeps({
    verifyTokenHash: async () => ({ user: { id: "auth-user-1", email_confirmed_at: null }, error: null }),
  });
  assert.equal((await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "valid" }, unconfirmed.deps)).outcome, "invalid");
  assert.equal(unconfirmed.calls.profile, 0);

  const inactive = callbackDeps({ findProfile: async () => ({ id: "profile-1", companyId: "company-1", role: "ANALYST", status: "INACTIVE" }) });
  assert.equal((await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "valid" }, inactive.deps)).outcome, "invalid");
  assert.equal(inactive.calls.session, 0);
});

test("confirmed employee remains pending and recovery callback grants no app session", async () => {
  const pending = callbackDeps({ findProfile: async () => ({ id: "profile-1", companyId: "company-1", role: "ANALYST", status: "PENDING" }) });
  assert.deepEqual(await processAuthCallback({ flow: "signup", locale: "ar", tokenHash: "valid" }, pending.deps), { outcome: "pending", locale: "ar" });
  assert.equal(pending.calls.session, 0);

  const recovery = callbackDeps();
  assert.deepEqual(await processAuthCallback({ flow: "recovery", locale: "en", tokenHash: "valid" }, recovery.deps), { outcome: "recovery", locale: "en" });
  assert.equal(recovery.calls.verifiedType, "recovery");
  assert.equal(recovery.calls.recovery, 1);
  assert.equal(recovery.calls.session, 0);
});

test("confirmed pending company administrator is activated before session creation", async () => {
  const company = callbackDeps({
    findProfile: async () => ({ id: "profile-1", companyId: "company-1", role: "COMPANY_ADMIN", status: "PENDING" }),
  });
  const result = await processAuthCallback({ flow: "signup", locale: "en", tokenHash: "valid" }, company.deps);
  assert.equal(result.outcome, "confirmed");
  assert.equal(company.calls.session, 1);
});

test("callback origins are isolated between localhost and production", () => {
  assert.equal(getAuthCallbackUrl("ar", "signup", undefined, "development"), "http://localhost:3000/api/auth/callback?locale=ar&flow=signup");
  assert.equal(getAuthCallbackUrl("en", "recovery", undefined, "production"), "https://carbona.me/api/auth/callback?locale=en&flow=recovery");
  assert.throws(() => resolveAuthSiteOrigin("https://carbona.me", "development"));
  assert.throws(() => resolveAuthSiteOrigin("http://localhost:3000", "production"));
});

test("same-origin mutations are accepted and cross-origin browser mutations are rejected", () => {
  assert.equal(isSameOriginMutation(new Request("https://carbona.me/api/auth/login", { method: "POST", headers: { origin: "https://carbona.me" } })), true);
  assert.equal(isSameOriginMutation(new Request("https://carbona.me/api/auth/login", { method: "POST", headers: { origin: "https://attacker.example" } })), false);
  assert.equal(isSameOriginMutation(new Request("https://carbona.me/api/auth/login", { method: "POST", headers: { "sec-fetch-site": "cross-site" } })), false);
});

test("password recovery grants are purpose-bound and expire", () => {
  const previous = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "a-test-secret-with-at-least-32-characters-long";
  try {
    const token = signPasswordRecoveryGrant("auth-user-1", 1000);
    assert.equal(verifyPasswordRecoveryGrant(token, 1001), "auth-user-1");
    assert.equal(verifyPasswordRecoveryGrant(token, 1601), null);
    assert.equal(verifyPasswordRecoveryGrant(`${token}tampered`, 1001), null);
  } finally {
    if (previous === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previous;
  }
});

test("password reset updates only the verified recovery identity", async () => {
  const calls = [];
  const result = await finishPasswordReset("verified-grant", "a-new-long-password", {
    verifyGrant: (grant) => grant === "verified-grant" ? "auth-user-1" : null,
    updatePassword: async (authUserId, password) => {
      calls.push({ authUserId, password });
      return true;
    },
  });
  assert.equal(result, "updated");
  assert.deepEqual(calls, [{ authUserId: "auth-user-1", password: "a-new-long-password" }]);

  const invalid = await finishPasswordReset("expired-grant", "another-long-password", {
    verifyGrant: () => null,
    updatePassword: async () => { throw new Error("must not run"); },
  });
  assert.equal(invalid, "invalid");
});

test("duplicate registration stops before creating a second Supabase identity", async () => {
  let signupCalled = false;
  const result = await executeCompanyRegistration("used@example.com", {
    getConfigError: () => null,
    consumeRateLimit: async () => true,
    checkExistingConflicts: async () => "EMAIL_TAKEN",
    signUpWithSupabase: async () => {
      signupCalled = true;
      return { user: null, session: null, error: null };
    },
    createCompanyAndAdmin: async () => { throw new Error("must not run"); },
    classifyPersistenceError: () => null,
    removeSupabaseAuthUser: async () => true,
    serializeSessionUser: () => ({}),
    setSessionCookie: async () => {},
  });
  assert.equal(result.status, 409);
  assert.deepEqual(result.body, { error: "EMAIL_TAKEN" });
  assert.equal(signupCalled, false);
});
