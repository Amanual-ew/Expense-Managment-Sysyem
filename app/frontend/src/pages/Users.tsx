import { useState } from "react";
import { apiGet, apiPatch, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import { roleLabel, roles } from "../api/format";
import type { Department, Role, User } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, Card, DataTable, Field, Input, Modal, PageHeader, Select, type Column } from "../components/ui";

export default function Users() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);

  const { data: users, loading, refresh } = useApi(() => apiGet<User[]>("/users"));
  const { data: departments } = useApi(() => apiGet<Department[]>("/departments"));

  async function create(form: FormData) {
    try {
      await apiPost("/users", {
        name: form.get("name"),
        email: form.get("email"),
        password: form.get("password"),
        role: form.get("role"),
        departmentId: form.get("departmentId") ? Number(form.get("departmentId")) : null,
      });
      toast.success("User created");
      setCreateOpen(false);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function update(u: User, changes: Partial<{ role: Role; departmentId: number | null; isActive: boolean }>) {
    try {
      await apiPatch(`/users/${u.id}`, changes);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  const columns: Column<User>[] = [
    { key: "name", header: "Name", render: (u) => <div><div className="font-medium text-navy-900">{u.name}</div><div className="text-xs text-navy-400">{u.email}</div></div> },
    { key: "role", header: "Role", render: (u) => (
      <Select value={u.role} disabled={u.id === me?.id} onChange={(e) => update(u, { role: e.target.value as Role })} className="text-xs">
        {roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
      </Select>
    ) },
    { key: "department", header: "Department", render: (u) => (
      <Select value={u.departmentId ?? ""} onChange={(e) => update(u, { departmentId: e.target.value ? Number(e.target.value) : null })} className="text-xs">
        <option value="">None</option>
        {(departments ?? []).filter((d) => d.isActive || d.id === u.departmentId).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </Select>
    ) },
    { key: "status", header: "Status", render: (u) => (
      <Button size="sm" variant={u.isActive ? "ghost" : "danger"} disabled={u.id === me?.id} title={u.isActive ? "Account can sign in" : "Suspended: sign-in is blocked"} onClick={() => update(u, { isActive: !u.isActive })}>
        {u.isActive ? "Active" : "Suspended"}
      </Button>
    ) },
  ];

  return (
    <>
      <PageHeader title="Users" description="Manage user accounts and roles" actions={<Button onClick={() => setCreateOpen(true)}>New User</Button>} />
      <DataTable columns={columns} rows={users ?? []} rowKey={(u) => u.id} loading={loading} emptyTitle="No users" />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New User" size="lg"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="user-form" type="submit">Create</Button></>}>
        <form id="user-form" onSubmit={(e) => { e.preventDefault(); create(new FormData(e.currentTarget)); }} className="grid gap-3 sm:grid-cols-2">
          <Field label="Full Name" required><Input name="name" required minLength={2} /></Field>
          <Field label="Email" required><Input name="email" type="email" required /></Field>
          <Field label="Temporary Password" required hint="8+ characters"><Input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /></Field>
          <Field label="Role" required><Select name="role" defaultValue="EMPLOYEE">{roles.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}</Select></Field>
          <Field label="Department"><Select name="departmentId"><option value="">None</option>{(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
        </form>
      </Modal>
    </>
  );
}
