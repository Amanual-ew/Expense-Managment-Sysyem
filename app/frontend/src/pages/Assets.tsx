import { useState } from "react";
import { apiDelete, apiGet, apiPatch, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import { assetStatusLabel, etb } from "../api/format";
import type { Asset, AssetStatus, Category } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, ConfirmDialog, DataTable, Field, Input, Modal, PageHeader, Select, StatusBadge, type Column } from "../components/ui";

const STATUSES: AssetStatus[] = ["AVAILABLE", "ALLOCATED", "IN_MAINTENANCE", "DAMAGED", "LOST", "RETIRED"];
const CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR"] as const;

export default function Assets() {
  const { user } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Asset | null>(null);

  const canManage = ["SUPER_ADMIN", "RESOURCE_MANAGER"].includes(user?.role ?? "");

  const query = new URLSearchParams();
  if (search) query.set("search", search);
  if (statusFilter) query.set("status", statusFilter);

  const { data: assets, loading, refresh } = useApi(() => apiGet<Asset[]>(`/assets${query.toString() ? `?${query}` : ""}`), [search, statusFilter]);
  const { data: categories } = useApi(() => apiGet<Category[]>("/categories?type=ASSET"));

  async function create(form: FormData) {
    try {
      await apiPost("/assets", {
        name: form.get("name"),
        serialNumber: form.get("serialNumber") || null,
        categoryId: Number(form.get("categoryId")),
        purchaseDate: form.get("purchaseDate") || null,
        cost: form.get("cost") || undefined,
        condition: form.get("condition"),
      });
      toast.success("Asset registered");
      setCreateOpen(false);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function setStatus(a: Asset, status: AssetStatus) {
    try {
      await apiPatch(`/assets/${a.id}`, { status });
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/assets/${deleteTarget.id}`);
      toast.success("Asset deleted");
      setDeleteTarget(null);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  const columns: Column<Asset>[] = [
    { key: "name", header: "Name", render: (a) => <span className="font-medium text-navy-900">{a.name}</span> },
    { key: "serialNumber", header: "Serial", render: (a) => <span className="text-navy-500">{a.serialNumber ?? "—"}</span> },
    { key: "category", header: "Category", render: (a) => a.category.name },
    { key: "cost", header: "Cost", align: "right", render: (a) => a.cost ? etb(a.cost) : "—" },
    { key: "condition", header: "Condition", render: (a) => <span className="capitalize">{a.condition.toLowerCase()}</span> },
    { key: "status", header: "Status", render: (a) => canManage ? (
      <Select value={a.status} onChange={(e) => setStatus(a, e.target.value as AssetStatus)} className="text-xs">{STATUSES.map((s) => <option key={s} value={s}>{assetStatusLabel[s]}</option>)}</Select>
    ) : <StatusBadge status={a.status} /> },
    { key: "assigned", header: "Assigned To", render: (a) => a.allocations[0]?.user?.name ?? a.allocations[0]?.department?.name ?? "—" },
    ...(canManage ? [{ key: "actions", header: "", align: "right" as const, render: (a: Asset) => <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(a)}>Delete</Button> }] : []),
  ];

  return (
    <>
      <PageHeader title="Assets" description="Organizational resources and equipment" actions={canManage && <Button onClick={() => setCreateOpen(true)}>Register Asset</Button>} />

      <div className="mb-4 flex flex-wrap gap-2">
        <Input placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="max-w-xs">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{assetStatusLabel[s]}</option>)}
        </Select>
      </div>

      <DataTable columns={columns} rows={assets ?? []} rowKey={(a) => a.id} loading={loading} emptyTitle="No assets found" emptyMessage="Register your first asset to start tracking it." />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register Asset" size="lg"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="asset-form" type="submit">Register</Button></>}>
        <form id="asset-form" onSubmit={(e) => { e.preventDefault(); create(new FormData(e.currentTarget)); }} className="grid gap-3 sm:grid-cols-2">
          <Field label="Asset Name" required><Input name="name" required minLength={2} placeholder="e.g. Dell Latitude 5440" /></Field>
          <Field label="Serial Number"><Input name="serialNumber" placeholder="Optional" /></Field>
          <Field label="Category" required><Select name="categoryId" required><option value="">Select…</option>{(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Condition"><Select name="condition" defaultValue="NEW">{CONDITIONS.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase()}</option>)}</Select></Field>
          <Field label="Purchase Date"><Input name="purchaseDate" type="date" /></Field>
          <Field label="Cost (ETB)"><Input name="cost" type="number" step="0.01" min="0" placeholder="0.00" /></Field>
        </form>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} title="Delete Asset" message={`Delete "${deleteTarget?.name}"? Only assets with no linked records can be deleted.`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </>
  );
}
