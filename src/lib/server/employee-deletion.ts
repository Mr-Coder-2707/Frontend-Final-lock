export type EmployeeRemovalTarget = {
  id: string;
  companyId: string;
  authUserId: string | null;
  status: string;
};

export type EmployeeRemovalDeps = {
  findEmployee: (id: string, companyId: string) => Promise<EmployeeRemovalTarget | null>;
  isSupabaseAdminConfigured: () => boolean;
  removeSupabaseAuthUser: (authUserId: string) => Promise<boolean>;
  deactivateLocally: (id: string, companyId: string) => Promise<void>;
  clearAuthUserId: (id: string, companyId: string) => Promise<void>;
};

export type EmployeeRemovalResult =
  | {
      status: 200;
      body: {
        ok: true;
        mode: "deactivated";
        authCleanup: "completed" | "not_needed";
      };
    }
  | {
      status: 503;
      body: {
        error: "AUTH_CLEANUP_PENDING";
        deactivated: true;
        authCleanup: "pending";
      };
    }
  | {
      status: 400 | 403 | 404;
      body: { error: string };
    };

/**
 * Failure-safe, retryable employee deactivation (never hard-deletes User rows,
 * preserving Report, UploadFile, Conversation, Message, and audit history):
 * 1. Deactivate locally first (INACTIVE, passwordHash cleared, pending invites revoked)
 *    while preserving `authUserId` for retryable external cleanup.
 * 2. Delete the Supabase Auth identity only after local deactivation succeeds.
 *    If Supabase Auth deletion fails, return 503 AUTH_CLEANUP_PENDING without
 *    restoring access or clearing `authUserId`, allowing safe idempotent retries.
 * 3. Clear `authUserId` only after external Auth cleanup succeeds.
 */
export async function safelyRemoveEmployee(
  actor: { id: string; companyId: string; role: string },
  targetId: string,
  deps: EmployeeRemovalDeps,
): Promise<EmployeeRemovalResult> {
  if (actor.role !== "COMPANY_ADMIN") {
    return { status: 403, body: { error: "FORBIDDEN" } };
  }
  if (targetId === actor.id) {
    return { status: 400, body: { error: "CANNOT_DELETE_SELF" } };
  }

  const existing = await deps.findEmployee(targetId, actor.companyId);
  if (!existing) {
    return { status: 404, body: { error: "NOT_FOUND" } };
  }

  // Step 1: Deactivate locally first so the user loses access even if Auth cleanup fails.
  await deps.deactivateLocally(existing.id, actor.companyId);

  if (!existing.authUserId) {
    return {
      status: 200,
      body: { ok: true, mode: "deactivated", authCleanup: "not_needed" },
    };
  }

  // Step 2: Remove the external Supabase Auth identity; preserve authUserId on failure for retry.
  if (!deps.isSupabaseAdminConfigured()) {
    return {
      status: 503,
      body: { error: "AUTH_CLEANUP_PENDING", deactivated: true, authCleanup: "pending" },
    };
  }
  const removed = await deps.removeSupabaseAuthUser(existing.authUserId);
  if (!removed) {
    return {
      status: 503,
      body: { error: "AUTH_CLEANUP_PENDING", deactivated: true, authCleanup: "pending" },
    };
  }

  // Step 3: Clear authUserId only after external cleanup succeeded.
  try {
    await deps.clearAuthUserId(existing.id, actor.companyId);
  } catch (error) {
    console.error(
      "[employees] failed to clear authUserId after Supabase cleanup:",
      error instanceof Error ? error.name : "unknown error",
    );
    return {
      status: 503,
      body: { error: "AUTH_CLEANUP_PENDING", deactivated: true, authCleanup: "pending" },
    };
  }
  return {
    status: 200,
    body: { ok: true, mode: "deactivated", authCleanup: "completed" },
  };
}
