import { useState } from "react";
import { apiGet, apiPatch, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import type { Department, User } from "../api/types";
import { useToast } from "../store/toast";
import { Button, Card, ConfirmDialog, DataTable, Field, Input, Modal, PageHeader, Select, type Column } from "../components/ui";

export default function Departments() {
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<Department | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const { data: departments, loading, refresh } = useApi(() => apiGet<Department[]>("/departments"));
  const { data: users } = useApi(() => apiGet<User[]>("/users"));

  async function create(form: FormData) {
    try {
      await apiPost("/departments", { name: form.get("name") });
      toast.success("Department created");
      setCreateOpen(false);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function update(id: number, changes: Partial<{ name: string; isActive: boolean; managerId: number | null }>) {
    try {
      await apiPatch(`/departments/${id}`, changes);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function confirmRename() {
    if (!renameTarget || !renameValue.trim()) { setRenameTarget(null); return; }
    await update(renameTarget.id, { name: renameValue.trim() });
    setRenameTarget(null);
  }

  const managers = (users ?? []).filter((u) => u.isActive && u.role === "DEPARTMENT_MANAGER");

  const columns: Column<Department>[] = [
    { key: "name", header: "Name", render: (d) => <span className="font-medium text-navy-900">{d.name}</span> },
    { key: "manager", header: "Manager", render: (d) => (
      <Select value={d.managerId ?? ""} disabled={!d.isActive} onChange={(e) => update(d.id, { managerId: e.target.value ? Number(e.target.value) : null })} className="text-xs">
        <option value="">No manager</option>
        {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </Select>
    ) },
    { key: "members", header: "Members", align: "right", render: (d) => d._count.members },
    { key: "actions", header: "", align: "right", render: (d) => (
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => { setRenameTarget(d); setRenameValue(d.name); }}>Rename</Button>
        <Button size="sm" variant={d.isActive ? "ghost" : "danger"} onClick={() => update(d.id, { isActive: !d.isActive })}>{d.isActive ? "Deactivate" : "Activate"}</Button>
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Departments" description="Organizational departments" actions={<Button onClick={() => setCreateOpen(true)}>New Department</Button>} />
      <DataTable columns={columns} rows={departments ?? []} rowKey={(d) => d.id} loading={loading} emptyTitle="No departments" emptyMessage="Create your first department." />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Department" size="sm"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="dept-form" type="submit">Create</Button></>}>
        <form id="dept-form" onSubmit={(e) => { e.preventDefault(); create(new FormData(e.currentTarget)); }}>
          <Field label="Department Name" required><Input name="name" required minLength={2} placeholder="e.g. Finance" /></Field>
        </form>
      </Modal>

      <Modal open={!!renameTarget} onClose={() => setRenameTarget(null)} title="Rename Department" size="sm"
        footer={<><Button variant="ghost" onClick={() => setRenameTarget(null)}>Cancel</Button><Button onClick={confirmRename}>Save</Button></>}>
        <Field label="Department Name" required><Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} /></Field>
      </Modal>
    </>
  );
}
