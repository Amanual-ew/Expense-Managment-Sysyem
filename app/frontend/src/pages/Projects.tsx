import { useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import type { Project } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, ConfirmDialog, DataTable, Field, Input, Modal, PageHeader, Select, StatusBadge, type Column } from "../components/ui";

const STATUSES = ["PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"] as const;

export default function Projects() {
  const { user } = useAuth();
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  const canManage = user?.role === "MANAGEMENT";
  const canCreate = user?.role === "DEPARTMENT_MANAGER";

  const { data: projects, loading, refresh } = useApi(() => apiGet<Project[]>("/projects"));

  async function create(form: FormData) {
    try {
      await apiPost("/projects", {
        name: form.get("name"),
        status: form.get("status"),
      });
      toast.success("Project created");
      setCreateOpen(false);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function setStatus(p: Project, status: string) {
    try {
      await apiPatch(`/projects/${p.id}`, { status });
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/projects/${deleteTarget.id}`);
      toast.success("Project deleted");
      setDeleteTarget(null);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  const columns: Column<Project>[] = [
    { key: "name", header: "Name", render: (p) => <span className="font-medium text-navy-900">{p.name}</span> },
    { key: "manager", header: "Manager", render: (p) => p.manager?.name ?? "—" },
    { key: "expenses", header: "Expenses", align: "right", render: (p) => p._count.expenses },
    { key: "allocations", header: "Resources", align: "right", render: (p) => p._count.allocations },
    { key: "budgets", header: "Budgets", align: "right", render: (p) => p._count.budgets },
    { key: "status", header: "Status", render: (p) => canManage ? (
      <Select value={p.status} onChange={(e) => setStatus(p, e.target.value)} className="text-xs">{STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}</Select>
    ) : <StatusBadge status={p.status} /> },
    ...(canManage ? [{ key: "actions", header: "", align: "right" as const, render: (p: Project) => <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(p)}>Delete</Button> }] : []),
  ];

  return (
    <>
      <PageHeader title="Projects" description="Organizational projects with budgets and resources" actions={canCreate && <Button onClick={() => setCreateOpen(true)}>New Project</Button>} />
      <DataTable columns={columns} rows={projects ?? []} rowKey={(p) => p.id} loading={loading} emptyTitle="No projects yet" emptyMessage="Create a project to track its budget and resources." />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Project" size="md"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="proj-form" type="submit">Create</Button></>}>
        <form id="proj-form" onSubmit={(e) => { e.preventDefault(); create(new FormData(e.currentTarget)); }} className="space-y-3">
          <Field label="Project Name" required><Input name="name" required minLength={2} placeholder="Project name" /></Field>
          <p className="text-xs text-navy-500 sm:col-span-2">You will automatically be assigned as the project manager.</p>
          <Field label="Status"><Select name="status" defaultValue="PLANNED">{STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}</Select></Field>
        </form>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} title="Delete Project" message={`Delete "${deleteTarget?.name}"? This cannot be undone.`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </>
  );
}