"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock3,
  Copy,
  KeyRound,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, IconCircle, StatusBadge } from "@/components/shared/primitives";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { employeesApi } from "@/lib/api/employees";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/store/session";
import type { Employee, Role } from "@/lib/api/types";

const ROLES: Role[] = ["COMPANY_ADMIN", "MANAGER", "ANALYST", "VIEWER"];
const STATUSES = ["ACTIVE", "PENDING", "INACTIVE"] as const;

/** Informational capability matrix per role. */
const ROLE_MATRIX: Record<Role, string[]> = {
  COMPANY_ADMIN: ["dashboard", "records", "production", "reports", "ai", "admin"],
  MANAGER: ["dashboard", "records", "production", "reports", "ai"],
  ANALYST: ["dashboard", "records", "production", "reports", "ai"],
  VIEWER: ["dashboard", "reports"],
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function isEmail(v: string): boolean {
  return /\S+@\S+\.\S+/.test(v.trim());
}

export function AdminPage() {
  const { t, formatNumber, formatDate } = useI18n();
  const { user } = useSession();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);

  const canManage = user?.role === "COMPANY_ADMIN" || user?.role === "MANAGER";

  const employeesQ = useQuery({
    queryKey: ["employees"],
    queryFn: employeesApi.list,
    enabled: canManage,
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["employees"] });

  const setStatusMut = useMutation({
    mutationFn: (v: { id: string; status: "ACTIVE" | "INACTIVE"; name: string }) =>
      employeesApi.setStatus(v.id, v.status),
    onSuccess: (_d, v) => {
      toast({
        title: t(v.status === "ACTIVE" ? "admin.toast.activated" : "admin.toast.deactivated", { name: v.name }),
      });
      void invalidate();
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const removeMut = useMutation({
    mutationFn: (v: { id: string; name: string; toastKey: "admin.toast.rejected" | "admin.toast.deleted" }) =>
      employeesApi.remove(v.id),
    onSuccess: (_d, v) => {
      toast({ title: t(v.toastKey, { name: v.name }) });
      setDeleteTarget(null);
      void invalidate();
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const employees = employeesQ.data?.employees ?? [];
  const stats = employeesQ.data?.stats ?? { total: 0, pending: 0, active: 0 };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter(
      (e) =>
        (statusFilter === "all" || e.status === statusFilter) &&
        (roleFilter === "all" || e.role === roleFilter) &&
        (q === "" ||
          e.name.toLowerCase().includes(q) ||
          e.email.toLowerCase().includes(q) ||
          e.department.toLowerCase().includes(q)),
    );
  }, [employees, search, statusFilter, roleFilter]);

  return (
    <main className="px-4 lg:px-8 py-6">
      <PageHeader
        title={t("admin.title")}
        description={t("app.pageDescriptions.admin")}
        actions={
          canManage ? (
            <Button onClick={() => setAddOpen(true)}>
              <UserPlus aria-hidden="true" />
              {t("admin.addEmployee")}
            </Button>
          ) : undefined
        }
      />

      {/* Stats */}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {(
          [
            { icon: Users, tone: "sage" as const, label: t("admin.stats.total"), value: stats.total },
            { icon: Clock3, tone: "gold" as const, label: t("admin.stats.pending"), value: stats.pending },
            { icon: UserCheck, tone: "blue" as const, label: t("admin.stats.active"), value: stats.active },
          ]
        ).map((card) => (
          <div key={card.label} className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(22,36,27,0.05)]">
            <div className="flex items-start gap-4">
              <IconCircle tone={card.tone}>
                <card.icon className="size-5" aria-hidden="true" />
              </IconCircle>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-muted-foreground">{card.label}</p>
                <p className="display mt-1 text-[26px] font-semibold leading-none tracking-tight text-foreground">
                  {formatNumber(card.value)}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Toolbar + table */}
      <section className="mt-6 overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("admin.table.search")}
              aria-label={t("admin.table.search")}
              className="ps-9"
            />
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-44" aria-label={t("admin.table.allStatuses")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("admin.table.allStatuses")}</SelectItem>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {t(`common.status.${s}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-full sm:w-52" aria-label={t("admin.table.allRoles")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("admin.table.allRoles")}</SelectItem>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {t(`admin.roles.${r}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="overflow-x-auto">
          {employeesQ.isLoading ? (
            <div className="space-y-3 p-4">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-11 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Users className="size-5" aria-hidden="true" />} title={t("admin.table.empty")} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t("admin.table.colName")}</TableHead>
                  <TableHead>{t("admin.table.colEmail")}</TableHead>
                  <TableHead>{t("admin.table.colRole")}</TableHead>
                  <TableHead>{t("admin.table.colDepartment")}</TableHead>
                  <TableHead>{t("admin.table.colStatus")}</TableHead>
                  <TableHead>{t("admin.table.colJoined")}</TableHead>
                  <TableHead className="text-end">{t("admin.table.colActions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((e) => {
                  const self = user?.id === e.id;
                  return (
                    <TableRow key={e.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8">
                            <AvatarFallback className="bg-forest-800 text-xs font-semibold text-[#f9f5ec]">
                              {initials(e.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {e.name}
                              {self && <span className="ms-1 text-xs font-normal text-muted-foreground">{t("admin.table.you")}</span>}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{e.email}</TableCell>
                      <TableCell className="text-sm">{t(`admin.roles.${e.role}`)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{e.department}</TableCell>
                      <TableCell>
                        <StatusBadge status={e.status} label={t(`common.status.${e.status}`)} />
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{formatDate(e.joinedAt)}</TableCell>
                      <TableCell className="text-end">
                        <RowActions
                          employee={e}
                          self={self}
                          onDelete={() => setDeleteTarget(e)}
                          onStatus={(v) => setStatusMut.mutate(v)}
                          onRemove={(v) => removeMut.mutate(v)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </section>

      {/* Add employee */}
      <AddDialog open={addOpen} onOpenChange={setAddOpen} onDone={invalidate} />

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("common.delete")}</AlertDialogTitle>
            <AlertDialogDescription>{deleteTarget?.name}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(ev) => {
                ev.preventDefault();
                if (deleteTarget)
                  removeMut.mutate({ id: deleteTarget.id, name: deleteTarget.name, toastKey: "admin.toast.deleted" });
              }}
            >
              {removeMut.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Add employee dialog (invite code success view)
// ---------------------------------------------------------------------------

function AddDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("ANALYST");
  const [department, setDepartment] = useState("");
  const [created, setCreated] = useState<{ name: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const addMut = useMutation({
    mutationFn: () => employeesApi.add({ name: name.trim(), email: email.trim(), role, department: department.trim() }),
    onSuccess: ({ employee, invite }) => {
      setCreated({ name: employee.name, code: invite.code });
      setCopied(false);
      onDone();
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  function reset() {
    setName("");
    setEmail("");
    setRole("ANALYST");
    setDepartment("");
    setCreated(null);
    setCopied(false);
  }

  function copyCode() {
    if (!created) return;
    navigator.clipboard
      .writeText(created.code)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => toast({ title: t("common.error"), variant: "destructive" }));
  }

  const valid = name.trim().length > 1 && isEmail(email);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("admin.addDialog.title")}</DialogTitle>
          <DialogDescription>{t("admin.addDialog.desc")}</DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg bg-accent/60 p-4">
              <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-forest-700 dark:text-emerald-300">
                <Check className="size-4" aria-hidden="true" />
              </span>
              <p className="text-sm">{t("admin.addDialog.created", { name: created.name })}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-code">{t("admin.addDialog.codeLabel")}</Label>
              <div className="flex items-center gap-2">
                <code
                  id="invite-code"
                  className="min-w-0 flex-1 truncate rounded-md bg-muted px-3 py-2 font-mono font-semibold tracking-wider"
                >
                  {created.code}
                </code>
                <Button type="button" variant="outline" onClick={copyCode}>
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  {copied ? t("admin.addDialog.copied") : t("admin.addDialog.copy")}
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  reset();
                  onOpenChange(false);
                }}
              >
                {t("common.close")}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid && !addMut.isPending) addMut.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="add-name">{t("admin.addDialog.fullName")}</Label>
              <Input id="add-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-email">{t("admin.addDialog.email")}</Label>
              <Input
                id="add-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                aria-invalid={email !== "" && !isEmail(email)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="add-role">{t("admin.addDialog.role")}</Label>
                <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                  <SelectTrigger id="add-role" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {t(`admin.roles.${r}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-dept">{t("admin.addDialog.department")}</Label>
                <Input id="add-dept" value={department} onChange={(e) => setDepartment(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  reset();
                  onOpenChange(false);
                }}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={!valid || addMut.isPending}>
                {addMut.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                {t("admin.addDialog.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Row actions — dropdown + per-row dialog state (kept outside the menu content
// so dialogs stay mounted after the menu closes)
// ---------------------------------------------------------------------------

function RowActions({
  employee,
  self,
  onDelete,
  onStatus,
  onRemove,
}: {
  employee: Employee;
  self: boolean;
  onDelete: () => void;
  onStatus: (v: { id: string; status: "ACTIVE" | "INACTIVE"; name: string }) => void;
  onRemove: (v: { id: string; name: string; toastKey: "admin.toast.rejected" | "admin.toast.deleted" }) => void;
}) {
  const { t } = useI18n();
  const [permsOpen, setPermsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={employee.name}>
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {employee.status === "PENDING" && (
            <>
              <DropdownMenuItem onClick={() => onStatus({ id: employee.id, status: "ACTIVE", name: employee.name })}>
                <Check aria-hidden="true" />
                {t("admin.table.approve", { name: employee.name })}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => onRemove({ id: employee.id, name: employee.name, toastKey: "admin.toast.rejected" })}
              >
                <X aria-hidden="true" />
                {t("admin.table.reject", { name: employee.name })}
              </DropdownMenuItem>
            </>
          )}
          {employee.status === "ACTIVE" && (
            <DropdownMenuItem
              disabled={self}
              onClick={() => onStatus({ id: employee.id, status: "INACTIVE", name: employee.name })}
            >
              <UserMinus aria-hidden="true" />
              {t("admin.table.deactivate", { name: employee.name })}
            </DropdownMenuItem>
          )}
          {employee.status === "INACTIVE" && (
            <DropdownMenuItem onClick={() => onStatus({ id: employee.id, status: "ACTIVE", name: employee.name })}>
              <UserCheck aria-hidden="true" />
              {t("admin.table.activate", { name: employee.name })}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setPermsOpen(true)}>
            <KeyRound aria-hidden="true" />
            {t("admin.table.permissions", { name: employee.name })}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil aria-hidden="true" />
            {t("common.edit")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" disabled={self} onClick={onDelete}>
            <Trash2 aria-hidden="true" />
            {t("common.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PermissionsDialog
        key={`${employee.id}|${employee.role}`}
        employee={employee}
        open={permsOpen}
        onOpenChange={setPermsOpen}
      />
      <EditDialog
        key={`${employee.id}|${employee.name}|${employee.role}|${employee.department}`}
        employee={employee}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
    </>
  );
}

// ---------------------------------------------------------------------------

function PermissionsDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Employee;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useI18n();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  // Remounted (keyed) whenever the employee's role changes, so state stays fresh.
  const [role, setRole] = useState<Role>(employee.role);

  const updateMut = useMutation({
    mutationFn: () => employeesApi.update(employee.id, { role }),
    onSuccess: () => {
      toast({ title: t("admin.permissionsDialog.saved") });
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const matrix = ROLE_MATRIX[role];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("admin.permissionsDialog.title", { name: employee.name })}</DialogTitle>
          <DialogDescription>{t("admin.permissionsDialog.desc")}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
          <span className="text-sm text-muted-foreground">{t("admin.permissionsDialog.current")}</span>
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-forest-700 dark:text-emerald-300">
            {t(`admin.roles.${employee.role}`)}
          </span>
        </div>

        <div className="space-y-2">
          <Label htmlFor="perm-role">{t("admin.permissionsDialog.changeRole")}</Label>
          <Select value={role} onValueChange={(v) => setRole(v as Role)}>
            <SelectTrigger id="perm-role" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(`admin.roles.${r}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <ul className="space-y-2 rounded-lg border border-border p-3" aria-label={t("admin.permissionsDialog.desc")}>
          {(["dashboard", "records", "production", "reports", "ai", "admin"] as const).map((cap) => {
            const allowed = matrix.includes(cap);
            return (
              <li key={cap} className="flex items-center gap-2.5 text-sm">
                {allowed ? (
                  <Check className="size-4 shrink-0 text-forest-600 dark:text-emerald-400" aria-label="allowed" />
                ) : (
                  <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span className={allowed ? "" : "text-muted-foreground"}>{t(`admin.permissionsDialog.matrix.${cap}`)}</span>
              </li>
            );
          })}
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => updateMut.mutate()} disabled={updateMut.isPending}>
            {updateMut.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t("admin.permissionsDialog.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Employee;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useI18n();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  // Remounted (keyed) whenever the employee row changes, so state stays fresh.
  const [name, setName] = useState(employee.name);
  const [role, setRole] = useState<Role>(employee.role);
  const [department, setDepartment] = useState(employee.department);

  const updateMut = useMutation({
    mutationFn: () =>
      employeesApi.update(employee.id, { name: name.trim(), role, department: department.trim() }),
    onSuccess: () => {
      toast({ title: t("admin.editDialog.saved") });
      onOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("admin.editDialog.title", { name: employee.name })}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length > 1 && !updateMut.isPending) updateMut.mutate();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="edit-name">{t("admin.editDialog.fullName")}</Label>
            <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-role">{t("admin.editDialog.role")}</Label>
              <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                <SelectTrigger id="edit-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`admin.roles.${r}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-dept">{t("admin.editDialog.department")}</Label>
              <Input id="edit-dept" value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={name.trim().length <= 1 || updateMut.isPending}>
              {updateMut.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t("admin.editDialog.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
