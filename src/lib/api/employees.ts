import { getDevAuth } from "./client";
import { carbonaApi } from "./carbona";
import type { Employee, InviteCode, AddEmployeeRequest, UpdateEmployeeRequest } from "./types";

export const employeesApi = {
  list: async () => {
    const memberships = await carbonaApi.memberships.list();
    const employees: Employee[] = memberships.map((membership) => ({
      id: membership.user_id,
      name: membership.user_id,
      email: membership.user_id,
      role: membership.role === "admin" ? "COMPANY_ADMIN" : "ANALYST",
      department: "Carbon Accounting",
      status: "ACTIVE",
      joinedAt: new Date(0).toISOString(),
    }));
    return {
      employees,
      stats: {
        total: employees.length,
        pending: 0,
        active: employees.length,
      },
    };
  },
  add: async (body: AddEmployeeRequest) => {
    const auth = getDevAuth();
    if (!auth) throw new Error("UNAUTHORIZED");
    await carbonaApi.memberships.upsert({
      user_id: body.email,
      company_id: auth.companyId,
      role: body.role === "COMPANY_ADMIN" ? "admin" : "employee",
    });
    const employee: Employee = {
      id: body.email,
      name: body.name,
      email: body.email,
      role: body.role,
      department: body.department,
      status: "ACTIVE",
      joinedAt: new Date().toISOString(),
    };
    return { employee, invite: { id: employee.id, code: "", used: false, createdAt: new Date().toISOString() } };
  },
  update: async (id: string, body: UpdateEmployeeRequest) => {
    const auth = getDevAuth();
    if (!auth) throw new Error("UNAUTHORIZED");
    await carbonaApi.memberships.upsert({
      user_id: id,
      company_id: auth.companyId,
      role: body.role === "COMPANY_ADMIN" ? "admin" : "employee",
    });
    return {
      employee: {
        id,
        name: body.name ?? id,
        email: id,
        role: body.role ?? "ANALYST",
        department: body.department ?? "Carbon Accounting",
        status: "ACTIVE",
        joinedAt: new Date(0).toISOString(),
      },
    };
  },
  setStatus: async (id: string, status: "ACTIVE" | "PENDING" | "INACTIVE") => ({
    employee: {
      id,
      name: id,
      email: id,
      role: "ANALYST" as const,
      department: "Carbon Accounting",
      status,
      joinedAt: new Date(0).toISOString(),
    },
  }),
  remove: async (id: string) => {
    const auth = getDevAuth();
    if (!auth) throw new Error("UNAUTHORIZED");
    await carbonaApi.memberships.revoke(id, auth.companyId);
    return { ok: true as const };
  },
};
