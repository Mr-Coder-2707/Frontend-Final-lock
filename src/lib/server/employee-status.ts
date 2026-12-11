export type EmployeeStatusTarget = {
  id: string;
  companyId: string;
  role: string;
  status: string;
};

export type EmployeeStatusDeps = {
  findEmployee: (id: string, companyId: string) => Promise<EmployeeStatusTarget | null>;
  updateActiveStatus: (
    id: string,
    companyId: string,
    nextStatus: "ACTIVE" | "PENDING" | "INACTIVE",
  ) => Promise<number>;
  getSerializedEmployee: (id: string, companyId: string) => Promise<Record<string, unknown> | null>;
};

export type EmployeeStatusResult =
  | { status: 200; body: { employee: Record<string, unknown> } }
  | { status: 403 | 404 | 409; body: { error: string } };

/**
 * Updates an employee's status atomically while preventing reactivation of
 * permanently deactivated (INACTIVE) accounts.
 */
export async function updateEmployeeStatus(
  actor: { companyId: string; role: string },
  targetId: string,
  nextStatus: "ACTIVE" | "PENDING" | "INACTIVE",
  deps: EmployeeStatusDeps,
): Promise<EmployeeStatusResult> {
  if (actor.role !== "COMPANY_ADMIN" && actor.role !== "MANAGER") {
    return { status: 403, body: { error: "FORBIDDEN" } };
  }

  const existing = await deps.findEmployee(targetId, actor.companyId);
  if (!existing) {
    return { status: 404, body: { error: "NOT_FOUND" } };
  }
  if (actor.role !== "COMPANY_ADMIN" && existing.role === "COMPANY_ADMIN") {
    return { status: 403, body: { error: "FORBIDDEN" } };
  }
  if (existing.status === "INACTIVE") {
    return { status: 409, body: { error: "EMPLOYEE_INACTIVE" } };
  }

  // Atomic DB-level guard: only update if the row is still not INACTIVE.
  const updatedCount = await deps.updateActiveStatus(existing.id, actor.companyId, nextStatus);
  if (updatedCount === 0) {
    return { status: 409, body: { error: "EMPLOYEE_INACTIVE" } };
  }

  const employee = await deps.getSerializedEmployee(existing.id, actor.companyId);
  if (!employee) {
    return { status: 404, body: { error: "NOT_FOUND" } };
  }
  return { status: 200, body: { employee } };
}
