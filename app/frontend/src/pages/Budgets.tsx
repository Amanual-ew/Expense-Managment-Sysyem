import { useState } from "react";
import { apiDelete, apiGet, apiPost } from "../api/client";
import { useApi, useMutation } from "../api/hooks";
import { etb, formatDate } from "../api/format";
import type { Budget, BudgetUtilization, Department, Project } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, Card, ConfirmDialog, DataTable, Field, Input, Modal, PageHeader, Select, type Column } from "../components/ui";

export default function Budgets() {
  const { user } = useAuth();
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Budget | null>(null);
  const mutation = useMutation();

  const canManage = user?.role === "FINANCE_OFFICER";

  const { data: budgets, loading, refresh } = useApi(() => apiGet<Budget[]>("/budgets"));
  const { data: departments } = useApi(() => apiGet<Department[]>("/departments"));
  const { data: projects } = useApi(() => apiGet<Project[]>("/projects"));

  // Fetch utilization for each budget in parallel.
  const budgetIds = budgets?.map((b) => b.id) ?? [];
  const { data: utilMap } = useApi(
    async () => {
      const entries = await Promise.all(
        budgetIds.map(async (id) => {
          try {
            const u = await apiGet<BudgetUtilization>(`/budgets/${id}/utilization`);
            return [id, u] as const;
          } catch {
            return [id, null] as const;
          }
        }),
      );
      return Object.fromEntries(entries) as Record<number, BudgetUtilization | null>;
    },
    [budgetIds.join(",")],
  );

  async function handleCreate(form: FormData) {
    const body = {
      departmentId: form.get("departmentId") ? Number(form.get("departmentId")) : null,
      projectId: form.get("projectId") ? Number(form.get("projectId")) : null,
      period: form.get("period"),
      startDate: form.get("startDate"),
      endDate: form.get("endDate"),
      amount: form.get("amount"),
    };
    const result = await mutation.mutate((_) => apiPost<Budget>("/budgets", body), undefined);
    if (result) {
      toast.success("Budget created");
      setCreateOpen(false);
      refresh();
    } else {
      toast.error(mutation.error ?? "Failed");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/budgets/${deleteTarget.id}`);
      toast.success("Budget deleted");
      setDeleteTarget(null);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  const columns: Column<Budget>[] = [
    { key: "scope", header: "Scope", render: (b) => b.department?.name ?? b.project?.name ?? "Org" },
    { key: "period", header: "Period", render: (b) => <span className="capitalize">{b.period.toLowerCase()}</span> },
    { key: "amount", header: "Total", align: "right", render: (b) => <span className="font-medium tabular-nums">{etb(b.amount)}</span> },
    { key: "used", header: "Used", align: "right", render: (b) => etb(utilMap?.[b.id]?.used ?? "0") },
    { key: "remaining", header: "Remaining", align: "right", render: (b) => { const u = utilMap?.[b.id]; return <span className={`tabular-nums ${u?.overrun ? "font-medium text-danger" : ""}`}>{etb(u?.remaining ?? "0")}</span>; } },
    { key: "utilization", header: "Utilization", render: (b) => {
      const u = utilMap?.[b.id];
      if (!u) return "—";
      return <span className={u.overrun ? "font-medium text-danger" : ""}>{u.utilizationPct}%{u.overrun && " overrun"}</span>;
    } },
    { key: "dates", header: "Period Dates", render: (b) => <span className="text-xs text-navy-400">{formatDate(b.startDate)} – {formatDate(b.endDate)}</span> },
    ...(canManage ? [{ key: "actions", header: "", align: "right" as const, render: (b: Budget) => <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(b)}>Delete</Button> }] : []),
  ];

  return (
    <>
      <PageHeader title="Budgets" description="Departmental and project budgets" actions={canManage && <Button onClick={() => setCreateOpen(true)}>New Budget</Button>} />
      <DataTable columns={columns} rows={budgets ?? []} rowKey={(b) => b.id} loading={loading} emptyTitle="No budgets yet" emptyMessage="Create a budget to track spending against a limit." />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Budget" size="lg"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="budget-form" type="submit" loading={mutation.loading}>Create</Button></>}>
        <form id="budget-form" onSubmit={(e) => { e.preventDefault(); handleCreate(new FormData(e.currentTarget)); }} className="grid gap-3 sm:grid-cols-2">
          <Field label="Department"><Select name="departmentId"><option value="">None</option>{(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Project"><Select name="projectId"><option value="">None</option>{(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Period" required><Select name="period" defaultValue="MONTHLY"><option value="MONTHLY">Monthly</option><option value="ANNUAL">Annual</option></Select></Field>
          <Field label="Amount (ETB)" required><Input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" /></Field>
          <Field label="Start Date" required><Input name="startDate" type="date" required /></Field>
          <Field label="End Date" required><Input name="endDate" type="date" required /></Field>
        </form>
        <p className="mt-3 text-xs text-navy-400">A budget must target a department or a project.</p>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} title="Delete Budget" message={`Delete "${deleteTarget?.department?.name ?? deleteTarget?.project?.name ?? "this budget"}"? This cannot be undone.`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </>
  );
}
