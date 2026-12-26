import { useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import { etb, formatDate } from "../api/format";
import type { Asset, MaintenanceRecord, MaintenanceStatus } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, ConfirmDialog, DataTable, Field, Input, Modal, PageHeader, Select, StatusBadge, Textarea, type Column } from "../components/ui";

const STATUSES: MaintenanceStatus[] = ["REQUESTED", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

export default function Maintenance() {
  const { user } = useAuth();
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [costTarget, setCostTarget] = useState<MaintenanceRecord | null>(null);
  const [costValue, setCostValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<MaintenanceRecord | null>(null);

  const canManage = ["SUPER_ADMIN", "RESOURCE_MANAGER"].includes(user?.role ?? "");

  const { data: records, loading, refresh } = useApi(() => apiGet<MaintenanceRecord[]>(`/maintenance${statusFilter ? `?status=${statusFilter}` : ""}`), [statusFilter]);
  const { data: assets } = useApi(() => apiGet<Asset[]>("/assets"));

  async function create(form: FormData) {
    try {
      await apiPost("/maintenance", {
        assetId: Number(form.get("assetId")),
        description: form.get("description"),
        scheduledDate: form.get("scheduledDate") || null,
      });
      toast.success("Maintenance request created");
      setCreateOpen(false);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function setStatus(m: MaintenanceRecord, status: MaintenanceStatus) {
    try {
      await apiPatch(`/maintenance/${m.id}`, { status });
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function saveCost() {
    if (!costTarget || !costValue) return;
    try {
      await apiPatch(`/maintenance/${costTarget.id}`, { cost: costValue });
      toast.success("Cost recorded");
      setCostTarget(null);
      setCostValue("");
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/maintenance/${deleteTarget.id}`);
      toast.success("Record deleted");
      setDeleteTarget(null);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  const columns: Column<MaintenanceRecord>[] = [
    { key: "asset", header: "Asset", render: (m) => <span className="font-medium text-navy-900">{m.asset.name}</span> },
    { key: "description", header: "Description", render: (m) => <span className="max-w-xs truncate">{m.description}</span> },
    { key: "status", header: "Status", render: (m) => canManage ? (
      <Select value={m.status} onChange={(e) => setStatus(m, e.target.value as MaintenanceStatus)} className="text-xs">{STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}</Select>
    ) : <StatusBadge status={m.status} /> },
    { key: "scheduled", header: "Scheduled", render: (m) => formatDate(m.scheduledDate) },
    { key: "completed", header: "Completed", render: (m) => formatDate(m.completedDate) },
    { key: "cost", header: "Cost", align: "right", render: (m) => m.cost ? etb(m.cost) : (canManage && <Button size="sm" variant="ghost" onClick={() => { setCostTarget(m); setCostValue(""); }}>Set</Button>) },
    ...(canManage ? [{ key: "actions", header: "", align: "right" as const, render: (m: MaintenanceRecord) => <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(m)}>Delete</Button> }] : []),
  ];

  return (
    <>
      <PageHeader title="Maintenance" description="Asset maintenance requests and service history" actions={<Button onClick={() => setCreateOpen(true)}>New Request</Button>} />

      <div className="mb-4">
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="max-w-xs">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
        </Select>
      </div>

      <DataTable columns={columns} rows={records ?? []} rowKey={(m) => m.id} loading={loading} emptyTitle="No maintenance records" emptyMessage="Register a maintenance request to track asset servicing." />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Maintenance Request" size="md"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="maint-form" type="submit">Register</Button></>}>
        <form id="maint-form" onSubmit={(e) => { e.preventDefault(); create(new FormData(e.currentTarget)); }} className="space-y-3">
          <Field label="Asset" required><Select name="assetId" required><option value="">Select…</option>{(assets ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}{a.serialNumber ? ` (${a.serialNumber})` : ""}</option>)}</Select></Field>
          <Field label="Description" required><Textarea name="description" required minLength={5} rows={3} placeholder="Describe the issue or service needed" /></Field>
          <Field label="Scheduled Date"><Input name="scheduledDate" type="date" /></Field>
        </form>
      </Modal>

      <Modal open={!!costTarget} onClose={() => setCostTarget(null)} title="Set Maintenance Cost" size="sm"
        footer={<><Button variant="ghost" onClick={() => setCostTarget(null)}>Cancel</Button><Button onClick={saveCost} disabled={!costValue}>Save</Button></>}>
        <Field label="Cost (ETB)" required><Input type="number" step="0.01" min="0" value={costValue} onChange={(e) => setCostValue(e.target.value)} placeholder="0.00" /></Field>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} title="Delete Record" message="Delete this maintenance record?" confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </>
  );
}
