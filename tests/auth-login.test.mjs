import test from "node:test";
import assert from "node:assert/strict";

const { executeLogin } = await import("../src/lib/server/auth-login.ts");
const { mapSupabaseAuthError } = await import("../src/lib/auth/supabase-errors.ts");
const { signToken, verifyToken } = await import("../src/lib/auth/crypto.ts");

function makeUser(overrides = {}) {
  return {
    id: "user-1",
    companyId: "company-1",
    role: "ANALYST",
    status: "ACTIVE",
    name: "Amina",
    email: "amina@example.com",
    ...overrides,
  };
}

function makeDeps(overrides = {}) {
  return {
    getConfigError: () => null,
    consumeRateLimit: async () => true,
    signInWithSupabase: async () => ({ user: { id: "supa-1", email_confirmed_at: "2026-01-01T00:00:00Z" }, error: null }),
    findUserByAuthId: async () => makeUser(),
    serializeUser: (u) => ({ id: u.id, companyId: u.companyId, role: u.role, status: u.status }),
    setSessionCookie: async () => {},
    maxAgeDefault: 604800,
    maxAgeRemember: 2592000,
    ...overrides,
  };
}

test("executeLogin succeeds for valid Supabase identity and active CARBONA user", async () => {
  let cookieArgs = null;
  const res = await executeLogin(
    { email: "Amina@Example.com", password: "correct-password", remember: false },
    makeDeps({
      setSessionCookie: async (user, maxAge) => {
        cookieArgs = { user, maxAge };
      },
    }),
  );

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    id: "user-1",
    companyId: "company-1",
    role: "ANALYST",
    status: "ACTIVE",
  });
  assert.equal(cookieArgs.maxAge, 604800);
});

test("executeLogin uses extended maxAge when remember is true", async () => {
  let maxAgeUsed = 0;
  const res = await executeLogin(
    { email: "amina@example.com", password: "correct-password", remember: true },
    makeDeps({
      setSessionCookie: async (_user, maxAge) => {
        maxAgeUsed = maxAge;
      },
    }),
  );

  assert.equal(res.status, 200);
  assert.equal(maxAgeUsed, 2592000);
});

test("executeLogin returns 503 with missing env var names when Supabase is unconfigured", async () => {
  let supabaseCalled = false;
  const res = await executeLogin(
    { email: "amina@example.com", password: "pw" },
    makeDeps({
      getConfigError: () => ({
        error: "AUTH_NOT_CONFIGURED",
        missing: ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"],
      }),
      signInWithSupabase: async () => {
        supabaseCalled = true;
        return { user: null, error: null };
      },
    }),
  );

  assert.equal(res.status, 503);
  assert.deepEqual(res.body, {
    error: "AUTH_NOT_CONFIGURED",
    missing: ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"],
  });
  assert.equal(supabaseCalled, false);
});

test("executeLogin maps invalid credentials, unconfirmed email, and provider errors", async () => {
  const invalid = await executeLogin(
    { email: "amina@example.com", password: "wrong" },
    makeDeps({
      signInWithSupabase: async () => ({
        user: null,
        error: { code: "invalid_credentials", status: 400 },
      }),
    }),
  );
  assert.equal(invalid.status, 401);
  assert.deepEqual(invalid.body, { error: "INVALID_CREDENTIALS" });

  const unconfirmed = await executeLogin(
    { email: "amina@example.com", password: "pw" },
    makeDeps({
      signInWithSupabase: async () => ({
        user: null,
        error: { code: "email_not_confirmed", status: 400 },
      }),
    }),
  );
  assert.equal(unconfirmed.status, 403);
  assert.deepEqual(unconfirmed.body, { error: "EMAIL_NOT_CONFIRMED" });

  const networkFail = await executeLogin(
    { email: "amina@example.com", password: "pw" },
    makeDeps({
      signInWithSupabase: async () => {
        throw new Error("fetch failed");
      },
    }),
  );
  assert.equal(networkFail.status, 503);
  assert.deepEqual(networkFail.body, { error: "AUTH_PROVIDER_ERROR" });
});

test("executeLogin rejects missing CARBONA user profile without auto-provisioning", async () => {
  let cookieSet = false;
  const res = await executeLogin(
    { email: "orphan@example.com", password: "pw" },
    makeDeps({
      findUserByAuthId: async () => null,
      setSessionCookie: async () => {
        cookieSet = true;
      },
    }),
  );

  assert.equal(res.status, 403);
  assert.deepEqual(res.body, { error: "ACCOUNT_PROFILE_NOT_FOUND" });
  assert.equal(cookieSet, false);
});

test("executeLogin rejects INACTIVE users and handles database outages", async () => {
  let cookieSet = false;
  const inactive = await executeLogin(
    { email: "inactive@example.com", password: "pw" },
    makeDeps({
      findUserByAuthId: async () => makeUser({ status: "INACTIVE" }),
      setSessionCookie: async () => {
        cookieSet = true;
      },
    }),
  );
  assert.equal(inactive.status, 403);
  assert.deepEqual(inactive.body, { error: "ACCOUNT_INACTIVE" });
  assert.equal(cookieSet, false);

  const dbDown = await executeLogin(
    { email: "amina@example.com", password: "pw" },
    makeDeps({
      findUserByAuthId: async () => {
        throw new Error("Can't reach database server");
      },
    }),
  );
  assert.equal(dbDown.status, 503);
  assert.deepEqual(dbDown.body, { error: "DATABASE_UNAVAILABLE" });
});

test("executeLogin rejects confirmed employees until approval and rejects sessionless identities", async () => {
  let cookieSet = false;
  const pending = await executeLogin(
    { email: "pending@example.com", password: "pw" },
    makeDeps({
      findUserByAuthId: async () => makeUser({ status: "PENDING" }),
      setSessionCookie: async () => { cookieSet = true; },
    }),
  );
  assert.equal(pending.status, 403);
  assert.deepEqual(pending.body, { error: "ACCOUNT_PENDING" });
  assert.equal(cookieSet, false);

  const unconfirmedUser = await executeLogin(
    { email: "pending@example.com", password: "pw" },
    makeDeps({
      signInWithSupabase: async () => ({ user: { id: "supa-1", email_confirmed_at: null }, error: null }),
      setSessionCookie: async () => { cookieSet = true; },
    }),
  );
  assert.equal(unconfirmedUser.status, 403);
  assert.deepEqual(unconfirmedUser.body, { error: "EMAIL_NOT_CONFIRMED" });
  assert.equal(cookieSet, false);
});

test("mapSupabaseAuthError maps banned user to ACCOUNT_INACTIVE", () => {
  assert.deepEqual(mapSupabaseAuthError({ code: "user_banned" }), {
    status: 403,
    code: "ACCOUNT_INACTIVE",
  });
});

test("session tokens reject expired and tampered tokens", () => {
  const expired = signToken({ sub: "u1", companyId: "c1", role: "ANALYST" }, -10);
  assert.equal(verifyToken(expired), null);

  const valid = signToken({ sub: "u1", companyId: "c1", role: "ANALYST" }, 60);
  const tampered = `${valid.slice(0, -4)}xxxx`;
  assert.equal(verifyToken(tampered), null);
});
