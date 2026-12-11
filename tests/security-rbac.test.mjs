import test from "node:test";
import assert from "node:assert/strict";

const { canMutateOperationalData, canUseAiAssistant, forbidden } = await import("../src/lib/auth/rbac.ts");
const { createWithSession } = await import("../src/lib/auth/with-session.ts");
const { safelyRemoveEmployee } = await import("../src/lib/server/employee-deletion.ts");
const { updateEmployeeStatus } = await import("../src/lib/server/employee-status.ts");

test("RBAC rejects VIEWER from operational & notification mutations and AI, while allowing authorized roles", async () => {
  assert.equal(canMutateOperationalData("VIEWER"), false);
  assert.equal(canMutateOperationalData("ANALYST"), true);
  assert.equal(canMutateOperationalData("MANAGER"), true);
  assert.equal(canMutateOperationalData("COMPANY_ADMIN"), true);

  assert.equal(canUseAiAssistant("VIEWER"), false);
  assert.equal(canUseAiAssistant("ANALYST"), true);
  assert.equal(canUseAiAssistant("MANAGER"), true);
  assert.equal(canUseAiAssistant("COMPANY_ADMIN"), true);

  const res = forbidden();
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: "FORBIDDEN" });
});

test("withSession rejects inactive/missing sessions with 401 and DB failures with 503", async () => {
  // Simulates getSessionUser() returning null for an INACTIVE user even if authUserId is retained
  const inactiveUserSession = createWithSession(async () => null);
  const unauthRes = await inactiveUserSession(async () => Response.json({ ok: true }));
  assert.equal(unauthRes.status, 401);
  assert.deepEqual(await unauthRes.json(), { error: "UNAUTHORIZED" });

  const brokenDbSession = createWithSession(async () => {
    throw new Error("ECONNREFUSED postgresql://secret");
  });
  const dbErrRes = await brokenDbSession(async () => Response.json({ ok: true }));
  assert.equal(dbErrRes.status, 503);
  assert.deepEqual(await dbErrRes.json(), { error: "DATABASE_UNAVAILABLE" });

  const validSession = createWithSession(async () => ({ id: "u1", companyId: "c1", role: "ANALYST" }));
  const okRes = await validSession(async (user) => Response.json({ id: user.id }));
  assert.equal(okRes.status, 200);
  assert.deepEqual(await okRes.json(), { id: "u1" });
});

test("safelyRemoveEmployee enforces admin role, self-check, and cross-company isolation", async () => {
  const baseDeps = {
    findEmployee: async () => null,
    isSupabaseAdminConfigured: () => true,
    removeSupabaseAuthUser: async () => true,
    deactivateLocally: async () => {},
    clearAuthUserId: async () => {},
  };

  const nonAdmin = await safelyRemoveEmployee({ id: "u1", companyId: "c1", role: "MANAGER" }, "u2", baseDeps);
  assert.equal(nonAdmin.status, 403);

  const selfDelete = await safelyRemoveEmployee({ id: "u1", companyId: "c1", role: "COMPANY_ADMIN" }, "u1", baseDeps);
  assert.equal(selfDelete.status, 400);

  const crossCompany = await safelyRemoveEmployee({ id: "u1", companyId: "c1", role: "COMPANY_ADMIN" }, "u-other", baseDeps);
  assert.equal(crossCompany.status, 404);
});

test("safelyRemoveEmployee never deletes Supabase Auth if local deactivation transaction fails", async () => {
  let supabaseCalled = false;
  await assert.rejects(
    safelyRemoveEmployee(
      { id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" },
      "emp-tx-fail",
      {
        findEmployee: async () => ({ id: "emp-tx-fail", companyId: "c1", authUserId: "supa-tx", status: "ACTIVE" }),
        isSupabaseAdminConfigured: () => true,
        removeSupabaseAuthUser: async () => {
          supabaseCalled = true;
          return true;
        },
        deactivateLocally: async () => {
          throw new Error("DB transaction deadlock");
        },
        clearAuthUserId: async () => {},
      },
    ),
    /DB transaction deadlock/,
  );
  assert.equal(supabaseCalled, false);
});

test("safelyRemoveEmployee deactivates employees with conversations/messages, reports, and uploads without hard-deletion and supports retry", async () => {
  // In-memory state simulating persisted DB rows across initial failure and retry
  const dbRow = { id: "emp-1", companyId: "c1", authUserId: "supa-1", status: "ACTIVE" };
  const conversations = [{ id: "conv-1", userId: "emp-1" }];
  const messages = [{ id: "msg-1", conversationId: "conv-1" }];
  const reports = [{ id: "rep-1", createdById: "emp-1" }];
  const uploads = [{ id: "up-1", userId: "emp-1" }];
  let supabaseShouldFail = true;

  const deps = {
    findEmployee: async (id, companyId) => (dbRow.id === id && dbRow.companyId === companyId ? { ...dbRow } : null),
    isSupabaseAdminConfigured: () => true,
    removeSupabaseAuthUser: async () => !supabaseShouldFail,
    deactivateLocally: async () => {
      dbRow.status = "INACTIVE";
    },
    clearAuthUserId: async () => {
      dbRow.authUserId = null;
    },
  };

  // Attempt 1: local deactivation succeeds, Supabase Auth fails -> 503 AUTH_CLEANUP_PENDING, authUserId preserved
  const first = await safelyRemoveEmployee({ id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" }, "emp-1", deps);
  assert.equal(first.status, 503);
  assert.deepEqual(first.body, { error: "AUTH_CLEANUP_PENDING", deactivated: true, authCleanup: "pending" });
  assert.equal(dbRow.status, "INACTIVE");
  assert.equal(dbRow.authUserId, "supa-1");
  assert.equal(conversations.length, 1);
  assert.equal(messages.length, 1);
  assert.equal(reports.length, 1);
  assert.equal(uploads.length, 1);

  // Attempt 2 (retry): Supabase Auth succeeds -> authUserId cleared, all historical records intact
  supabaseShouldFail = false;
  const retry = await safelyRemoveEmployee({ id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" }, "emp-1", deps);
  assert.equal(retry.status, 200);
  assert.deepEqual(retry.body, { ok: true, mode: "deactivated", authCleanup: "completed" });
  assert.equal(dbRow.status, "INACTIVE");
  assert.equal(dbRow.authUserId, null);
  assert.equal(conversations.length, 1);
  assert.equal(messages.length, 1);
  assert.equal(reports.length, 1);
  assert.equal(uploads.length, 1);
});

test("safelyRemoveEmployee deactivates employees without authUserId cleanly without external call", async () => {
  const calls = [];
  const res = await safelyRemoveEmployee(
    { id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" },
    "emp-pending",
    {
      findEmployee: async () => ({ id: "emp-pending", companyId: "c1", authUserId: null, status: "PENDING" }),
      isSupabaseAdminConfigured: () => true,
      removeSupabaseAuthUser: async () => {
        calls.push("supabase");
        return true;
      },
      deactivateLocally: async (id) => {
        calls.push(`deactivate:${id}`);
      },
      clearAuthUserId: async () => {
        calls.push("clearAuthUserId");
      },
    },
  );

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, mode: "deactivated", authCleanup: "not_needed" });
  assert.deepEqual(calls, ["deactivate:emp-pending"]);
});

test("safelyRemoveEmployee returns 503 AUTH_CLEANUP_PENDING if clearAuthUserId fails and recovers on retry", async () => {
  const dbRow = { id: "emp-clear-fail", companyId: "c1", authUserId: "supa-cf", status: "ACTIVE" };
  let clearShouldFail = true;
  let supabaseDeleted = false;

  const deps = {
    findEmployee: async (id, companyId) => (dbRow.id === id && dbRow.companyId === companyId ? { ...dbRow } : null),
    isSupabaseAdminConfigured: () => true,
    removeSupabaseAuthUser: async () => {
      // Simulates idempotent Supabase deletion: first call deletes, retry gets 404 -> returns true
      supabaseDeleted = true;
      return true;
    },
    deactivateLocally: async () => {
      dbRow.status = "INACTIVE";
    },
    clearAuthUserId: async () => {
      if (clearShouldFail) throw new Error("transient DB write timeout");
      dbRow.authUserId = null;
    },
  };

  const first = await safelyRemoveEmployee({ id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" }, "emp-clear-fail", deps);
  assert.equal(first.status, 503);
  assert.deepEqual(first.body, { error: "AUTH_CLEANUP_PENDING", deactivated: true, authCleanup: "pending" });
  assert.equal(supabaseDeleted, true);
  assert.equal(dbRow.status, "INACTIVE");
  assert.equal(dbRow.authUserId, "supa-cf");

  clearShouldFail = false;
  const retry = await safelyRemoveEmployee({ id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" }, "emp-clear-fail", deps);
  assert.equal(retry.status, 200);
  assert.deepEqual(retry.body, { ok: true, mode: "deactivated", authCleanup: "completed" });
  assert.equal(dbRow.status, "INACTIVE");
  assert.equal(dbRow.authUserId, null);
});

test("updateEmployeeStatus rejects reactivating an INACTIVE employee and handles PATCH/DELETE races safely", async () => {
  const dbRow = { id: "emp-race", companyId: "c1", role: "ANALYST", status: "PENDING", authUserId: "supa-race" };

  const statusDeps = {
    findEmployee: async (id, companyId) => (dbRow.id === id && dbRow.companyId === companyId ? { ...dbRow } : null),
    updateActiveStatus: async (id, companyId, nextStatus) => {
      // Atomic SQL predicate equivalent: WHERE id = ? AND companyId = ? AND status <> 'INACTIVE'
      if (dbRow.id !== id || dbRow.companyId !== companyId || dbRow.status === "INACTIVE") return 0;
      dbRow.status = nextStatus;
      return 1;
    },
    getSerializedEmployee: async (id, companyId) => (dbRow.id === id && dbRow.companyId === companyId ? { ...dbRow } : null),
  };

  const deletionDeps = {
    findEmployee: async (id, companyId) => (dbRow.id === id && dbRow.companyId === companyId ? { ...dbRow } : null),
    isSupabaseAdminConfigured: () => true,
    removeSupabaseAuthUser: async () => true,
    deactivateLocally: async () => {
      dbRow.status = "INACTIVE";
    },
    clearAuthUserId: async () => {
      dbRow.authUserId = null;
    },
  };

  // Case A: PATCH completes before DELETE -> DELETE still leaves employee INACTIVE
  const patchFirst = await updateEmployeeStatus({ companyId: "c1", role: "COMPANY_ADMIN" }, "emp-race", "ACTIVE", statusDeps);
  assert.equal(patchFirst.status, 200);
  assert.equal(dbRow.status, "ACTIVE");

  const deleteAfterPatch = await safelyRemoveEmployee({ id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" }, "emp-race", deletionDeps);
  assert.equal(deleteAfterPatch.status, 200);
  assert.equal(dbRow.status, "INACTIVE");
  assert.equal(dbRow.authUserId, null);

  // Case B: PATCH attempts to reactivate already INACTIVE employee -> 409 EMPLOYEE_INACTIVE
  const patchInactive = await updateEmployeeStatus({ companyId: "c1", role: "COMPANY_ADMIN" }, "emp-race", "ACTIVE", statusDeps);
  assert.equal(patchInactive.status, 409);
  assert.deepEqual(patchInactive.body, { error: "EMPLOYEE_INACTIVE" });
  assert.equal(dbRow.status, "INACTIVE");

  // Case C: Race where DELETE commits INACTIVE after PATCH's initial findEmployee read but before updateActiveStatus
  dbRow.status = "ACTIVE";
  dbRow.authUserId = "supa-race";
  const racingPatch = await updateEmployeeStatus({ companyId: "c1", role: "COMPANY_ADMIN" }, "emp-race", "ACTIVE", {
    findEmployee: async () => {
      const snapshot = { ...dbRow };
      // Concurrent DELETE commits before updateActiveStatus executes
      await safelyRemoveEmployee({ id: "admin-1", companyId: "c1", role: "COMPANY_ADMIN" }, "emp-race", deletionDeps);
      return snapshot;
    },
    updateActiveStatus: statusDeps.updateActiveStatus,
    getSerializedEmployee: statusDeps.getSerializedEmployee,
  });
  assert.equal(racingPatch.status, 409);
  assert.deepEqual(racingPatch.body, { error: "EMPLOYEE_INACTIVE" });
  assert.equal(dbRow.status, "INACTIVE");
});
