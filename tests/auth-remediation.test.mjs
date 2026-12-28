import test from "node:test";
import assert from "node:assert/strict";

const {
  executeCompanyRegistration,
  executeEmployeeRegistration,
} = await import("../src/lib/server/auth-registration.ts");
const {
  SESSION_ABSOLUTE_MAX_AGE,
  SESSION_ABSOLUTE_MAX_AGE_REMEMBER,
  SESSION_MAX_AGE,
  SESSION_MAX_AGE_REMEMBER,
  evaluateSessionRenewal,
  sessionCookieOptions,
  signToken,
  verifyToken,
} = await import("../src/lib/auth/crypto.ts");
const { resolveSession } = await import("../src/lib/auth/resolve-session.ts");
const { evaluateHealth } = await import("../src/lib/server/health.ts");

function makeCompanyDeps(overrides = {}) {
  return {
    getConfigError: () => null,
    consumeRateLimit: async () => true,
    checkExistingConflicts: async () => null,
    signUpWithSupabase: async () => ({
      user: { id: "supa-new-1", identities: [{ id: "id-1" }], email_confirmed_at: "2026-01-01T00:00:00Z" },
      session: { access_token: "tok" },
      error: null,
    }),
    createCompanyAndAdmin: async (authUserId) => ({
      id: "user-1",
      companyId: "comp-1",
      authUserId,
    }),
    classifyPersistenceError: () => null,
    removeSupabaseAuthUser: async () => true,
    serializeSessionUser: (c) => ({ id: c.id, companyId: c.companyId, role: "COMPANY_ADMIN" }),
    setSessionCookie: async () => {},
    ...overrides,
  };
}

function makeEmployeeDeps(overrides = {}) {
  return {
    getConfigError: () => null,
    consumeRateLimit: async () => true,
    validateInvitePrecheck: async () => null,
    signUpWithSupabase: async () => ({
      user: { id: "supa-emp-1", identities: [{ id: "id-1" }] },
      session: null,
      error: null,
    }),
    registerInvitedEmployee: async (authUserId) => ({
      id: "emp-1",
      companyId: "comp-1",
      authUserId,
    }),
    isEmailUniqueError: () => false,
    removeSupabaseAuthUser: async () => true,
    serializeSessionUser: (c) => ({ id: c.id, companyId: c.companyId, role: "ANALYST" }),
    setSessionCookie: async () => {},
    ...overrides,
  };
}

test("registration rejects missing Admin credentials before creating a Supabase identity", async () => {
  let signUpCalled = false;
  const configError = () => ({
    error: "AUTH_NOT_CONFIGURED",
    missing: ["SUPABASE_SECRET_KEY"],
  });

  const companyRes = await executeCompanyRegistration(
    "admin@example.com",
    makeCompanyDeps({
      getConfigError: configError,
      signUpWithSupabase: async () => {
        signUpCalled = true;
        return { user: null, session: null, error: null };
      },
    }),
  );
  assert.equal(companyRes.status, 503);
  assert.deepEqual(companyRes.body, {
    error: "AUTH_NOT_CONFIGURED",
    missing: ["SUPABASE_SECRET_KEY"],
  });

  const employeeRes = await executeEmployeeRegistration(
    "emp@example.com",
    makeEmployeeDeps({
      getConfigError: configError,
      signUpWithSupabase: async () => {
        signUpCalled = true;
        return { user: null, session: null, error: null };
      },
    }),
  );
  assert.equal(employeeRes.status, 503);
  assert.equal(signUpCalled, false);
});

test("successful company and employee registration return 201 RegistrationResult", async () => {
  let cookieSet = false;
  const companyRes = await executeCompanyRegistration(
    "admin@example.com",
    makeCompanyDeps({
      setSessionCookie: async () => {
        cookieSet = true;
      },
    }),
  );
  assert.equal(companyRes.status, 201);
  assert.equal(companyRes.body.emailConfirmationRequired, true);
  assert.equal(companyRes.body.user, null);
  assert.equal(cookieSet, false);

  const employeeRes = await executeEmployeeRegistration(
    "emp@example.com",
    makeEmployeeDeps(),
  );
  assert.equal(employeeRes.status, 201);
  assert.equal(employeeRes.body.user, null);
  assert.equal(employeeRes.body.emailConfirmationRequired, true);
});

test("registration rolls back exact Supabase Auth user when Prisma fails", async () => {
  let rolledBackId = null;
  const res = await executeCompanyRegistration(
    "admin@example.com",
    makeCompanyDeps({
      signUpWithSupabase: async () => ({
        user: { id: "supa-created-99", identities: [{ id: "id-1" }] },
        session: { access_token: "tok" },
        error: null,
      }),
      createCompanyAndAdmin: async () => {
        throw new Error("DB transaction failed");
      },
      removeSupabaseAuthUser: async (id) => {
        rolledBackId = id;
        return true;
      },
    }),
  );

  assert.equal(rolledBackId, "supa-created-99");
  assert.equal(res.status, 503);
  assert.deepEqual(res.body, { error: "ACCOUNT_SETUP_FAILED" });
});

test("registration returns AUTH_CLEANUP_PENDING when Supabase rollback fails", async () => {
  const companyRes = await executeCompanyRegistration(
    "admin@example.com",
    makeCompanyDeps({
      createCompanyAndAdmin: async () => {
        throw new Error("DB error");
      },
      removeSupabaseAuthUser: async () => false,
    }),
  );
  assert.equal(companyRes.status, 503);
  assert.deepEqual(companyRes.body, {
    error: "AUTH_CLEANUP_PENDING",
    cleanupPending: true,
  });

  const employeeRes = await executeEmployeeRegistration(
    "emp@example.com",
    makeEmployeeDeps({
      registerInvitedEmployee: async () => ({ error: "INVALID_CODE" }),
      removeSupabaseAuthUser: async () => {
        throw new Error("Supabase admin timeout");
      },
    }),
  );
  assert.equal(employeeRes.status, 503);
  assert.deepEqual(employeeRes.body, {
    error: "AUTH_CLEANUP_PENDING",
    cleanupPending: true,
  });
});

test("session renewal triggers only past threshold and enforces absolute maximum lifetime", async () => {
  const t0 = 1_700_000_000;
  const token = signToken({ sub: "u1", companyId: "c1", role: "ANALYST" }, SESSION_MAX_AGE, t0);

  // Before threshold (1 day elapsed, 6 days remaining >= 3.5d threshold) -> no renewal
  let renewed = false;
  const beforeThreshold = await resolveSession(
    {
      getCookieToken: async () => token,
      findUserById: async () => ({ id: "u1", companyId: "c1", role: "ANALYST", status: "ACTIVE" }),
      serializeUser: (u) => u,
      setSessionCookie: async () => {
        renewed = true;
      },
    },
    { renew: true, nowSeconds: t0 + 86_400 },
  );
  assert.ok(beforeThreshold);
  assert.equal(renewed, false);

  // Past threshold (5 days elapsed, 2 days remaining < 3.5d threshold) -> renews
  let nextCookie = null;
  const pastThreshold = await resolveSession(
    {
      getCookieToken: async () => token,
      findUserById: async () => ({ id: "u1", companyId: "c1", role: "ANALYST", status: "ACTIVE" }),
      serializeUser: (u) => u,
      setSessionCookie: async (user, maxAge, opts) => {
        nextCookie = { user, maxAge, opts };
      },
    },
    { renew: true, nowSeconds: t0 + 5 * 86_400 },
  );
  assert.ok(pastThreshold);
  assert.equal(nextCookie.maxAge, SESSION_MAX_AGE);
  assert.equal(nextCookie.opts.absExp, t0 + SESSION_ABSOLUTE_MAX_AGE);

  // Near absolute max lifetime (20d signed -> exp 27d; at 25d remaining=2d < 3.5d): clamps to absExp (5d)
  const nearAbsToken = signToken(
    { sub: "u1", companyId: "c1", role: "ANALYST", absExp: t0 + SESSION_ABSOLUTE_MAX_AGE, maxAge: SESSION_MAX_AGE },
    SESSION_MAX_AGE,
    t0 + 20 * 86_400,
  );
  const clamped = evaluateSessionRenewal(
    verifyToken(nearAbsToken, t0 + 25 * 86_400),
    t0 + 25 * 86_400,
  );
  assert.equal(clamped.renew, true);
  assert.equal(clamped.nextMaxAge, 5 * 86_400);

  // At absolute max lifetime (exp === absExp): no further renewal
  const atCapToken = signToken(
    { sub: "u1", companyId: "c1", role: "ANALYST", absExp: t0 + SESSION_ABSOLUTE_MAX_AGE, maxAge: SESSION_MAX_AGE },
    SESSION_MAX_AGE,
    t0 + 23 * 86_400,
  );
  const atCap = evaluateSessionRenewal(
    verifyToken(atCapToken, t0 + 28 * 86_400),
    t0 + 28 * 86_400,
  );
  assert.equal(atCap.renew, false);

  // Past absolute max lifetime -> verifyToken rejects
  assert.equal(verifyToken(nearAbsToken, t0 + SESSION_ABSOLUTE_MAX_AGE + 1), null);

  // Remember-me absolute max lifetime is 90 days
  const rememberToken = signToken(
    { sub: "u1", companyId: "c1", role: "ANALYST" },
    SESSION_MAX_AGE_REMEMBER,
    t0,
  );
  const rememberPayload = verifyToken(rememberToken, t0 + 1);
  assert.equal(rememberPayload.absExp, t0 + SESSION_ABSOLUTE_MAX_AGE_REMEMBER);
});

test("resolveSession rejects expired sessions, pending/inactive users, and company mismatches without renewal", async () => {
  const t0 = 1_700_000_000;
  const expiredToken = signToken({ sub: "u1", companyId: "c1", role: "ANALYST" }, 60, t0);
  const validToken = signToken({ sub: "u1", companyId: "c1", role: "ANALYST" }, SESSION_MAX_AGE, t0);

  let renewed = false;
  const expiredRes = await resolveSession(
    {
      getCookieToken: async () => expiredToken,
      findUserById: async () => ({ id: "u1", companyId: "c1", role: "ANALYST", status: "ACTIVE" }),
      serializeUser: (u) => u,
      setSessionCookie: async () => {
        renewed = true;
      },
    },
    { renew: true, nowSeconds: t0 + 120 },
  );
  assert.equal(expiredRes, null);
  assert.equal(renewed, false);

  const inactiveRes = await resolveSession(
    {
      getCookieToken: async () => validToken,
      findUserById: async () => ({ id: "u1", companyId: "c1", role: "ANALYST", status: "INACTIVE" }),
      serializeUser: (u) => u,
      setSessionCookie: async () => {
        renewed = true;
      },
    },
    { renew: true, nowSeconds: t0 + 6 * 86_400 },
  );
  assert.equal(inactiveRes, null);
  assert.equal(renewed, false);

  const pendingRes = await resolveSession(
    {
      getCookieToken: async () => validToken,
      findUserById: async () => ({ id: "u1", companyId: "c1", role: "ANALYST", status: "PENDING" }),
      serializeUser: (u) => u,
      setSessionCookie: async () => { renewed = true; },
    },
    { renew: true, nowSeconds: t0 + 6 * 86_400 },
  );
  assert.equal(pendingRes, null);
  assert.equal(renewed, false);

  const mismatchRes = await resolveSession(
    {
      getCookieToken: async () => validToken,
      findUserById: async () => ({ id: "u1", companyId: "c-other", role: "ANALYST", status: "ACTIVE" }),
      serializeUser: (u) => u,
      setSessionCookie: async () => {
        renewed = true;
      },
    },
    { renew: true, nowSeconds: t0 + 6 * 86_400 },
  );
  assert.equal(mismatchRes, null);
  assert.equal(renewed, false);
});

test("logout cookie clearing options match setSessionCookie attributes", () => {
  const setOpts = sessionCookieOptions(SESSION_MAX_AGE);
  const clearOpts = sessionCookieOptions(0);
  assert.deepEqual(clearOpts, { ...setOpts, maxAge: 0 });
});

test("health check reports auth.configured and auth.adminConfigured independently", async () => {
  const withoutAdmin = await evaluateHealth({
    pingDatabase: async () => {},
    checkSchemaReady: async () => {},
    isAuthConfigured: () => true,
    isAdminAuthConfigured: () => false,
    isAiConfigured: () => true,
  });
  assert.equal(withoutAdmin.status, 200);
  assert.deepEqual(withoutAdmin.body.checks.auth, {
    configured: true,
    adminConfigured: false,
  });

  const withAdmin = await evaluateHealth({
    pingDatabase: async () => {},
    checkSchemaReady: async () => {},
    isAuthConfigured: () => true,
    isAdminAuthConfigured: () => true,
    isAiConfigured: () => true,
  });
  assert.equal(withAdmin.status, 200);
  assert.deepEqual(withAdmin.body.checks.auth, {
    configured: true,
    adminConfigured: true,
  });
});
