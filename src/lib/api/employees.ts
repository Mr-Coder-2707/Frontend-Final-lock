import { del, get, patch, post } from "./client";
import type { Employee, InviteCode, AddEmployeeRequest, UpdateEmployeeRequest } from "./types";

export const employeesApi = {
  list: () =>
    get<{
      employees: Employee[];
      stats: { total: number; pending: number; active: number };
      inviteCodes: InviteCode[];
    }>("/api/admin/employees"),
  add: (body: AddEmployeeRequest) =>
    post<{ employee: Employee; invite: InviteCode }>("/api/admin/employees", body),
  update: (id: string, body: UpdateEmployeeRequest) =>
    patch<{ employee: Employee }>(`/api/admin/employees/${encodeURIComponent(id)}`, body),
  setStatus: (id: string, status: "ACTIVE" | "PENDING" | "INACTIVE") =>
    patch<{ employee: Employee }>(`/api/admin/employees/${encodeURIComponent(id)}/status`, { status }),
  remove: (id: string) => del<{ ok: true }>(`/api/admin/employees/${encodeURIComponent(id)}`),
};
